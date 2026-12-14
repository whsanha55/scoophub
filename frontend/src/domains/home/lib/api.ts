// /api/home/* 클라이언트. 응답은 ApiResponse 래핑이라 여기서 언랩하고, 오류 메시지는 서버의 detail 을 쓴다.
// 필드 이름·모양은 types/index.ts 와 여기만 바꾸면 된다. 화면 컴포넌트는 HTTP 상태를 해석하지 않는다.
import type { ApiResponse } from "@/shared/types";
import type {
  Candidate,
  CandidateInput,
  CandidatePatch,
  Destination,
  DestinationInput,
  DestinationPatch,
  LegStat,
  MeasureNowResult,
  NoteCreateInput,
  NoteDetail,
  NoteDetailResponse,
  NotePatchInput,
  NoteSummary,
  Place,
} from "../types";

const BASE = "/api/home";

// 에러 응답은 legacy 호환 {"detail": "..."} 라서 ApiResponse 의 error 와 함께 둘 다 본다.
type Envelope<T> = Partial<ApiResponse<T>> & { detail?: unknown };

// 로그인(401)·권한(403) 오류는 본문과 무관하게 우리말 안내로 바꾼다 — 서버나 인증 프록시가 영문 본문을 보내도
// 사용자에게는 같은 안내가 보여야 한다. 그 밖에는 응답 본문의 메시지(ApiResponse.error.message, legacy 호환 detail)를 쓴다.
function errorMessage(status: number, body: Envelope<unknown> | null, fallback: string): string {
  if (status === 401) return "로그인이 필요합니다";
  if (status === 403) return "사는곳 비교는 관리자만 사용할 수 있습니다";
  if (body?.error?.message) return body.error.message;
  if (typeof body?.detail === "string") return body.detail;
  return `${fallback} (HTTP ${status})`;
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: body === undefined ? undefined : { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function request<T>(path: string, init: RequestInit, fallback: string): Promise<T | null> {
  const res = await fetch(path, init);
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || body?.success !== true) {
    throw new Error(errorMessage(res.status, body, fallback));
  }
  return body.data ?? null;
}

// data 가 있어야 하는 요청. 래핑은 성공인데 data 가 비면 실패로 본다.
async function requireData<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
  const data = await request<T>(path, init, fallback);
  if (data === null) throw new Error(fallback);
  return data;
}

const notesPath = (noteId: number) => `${BASE}/notes/${noteId}`;
const childPath = (noteId: number, kind: "destinations" | "candidates", childId: number) =>
  `${notesPath(noteId)}/${kind}/${childId}`;

// 상세 응답의 note 를 펼쳐 화면 상태(NoteDetail)로 만든다. 목적지·후보지 수는 노트 목록에서만 쓰니까 뺀다.
function toNoteDetail(response: NoteDetailResponse): { note: NoteDetail; stats: LegStat[] } {
  const { note } = response;
  return {
    note: {
      id: note.id,
      title: note.title,
      weight_time: note.weight_time,
      weight_cost: note.weight_cost,
      weight_home: note.weight_home,
      budget_monthly_wan: note.budget_monthly_wan,
      settings: note.settings,
      last_opened_at: note.last_opened_at,
      destinations: response.destinations,
      candidates: response.candidates,
    },
    stats: response.stats,
  };
}

export const homeApi = {
  searchPlaces(query: string): Promise<Place[]> {
    const params = new URLSearchParams({ query });
    return requireData(`${BASE}/places?${params}`, {}, "장소 검색 실패");
  },

  listNotes(): Promise<NoteSummary[]> {
    return requireData(`${BASE}/notes`, {}, "비교 노트 목록 조회 실패");
  },

  createNote(input: NoteCreateInput): Promise<NoteSummary> {
    return requireData(`${BASE}/notes`, jsonInit("POST", input), "비교 노트 생성 실패");
  },

  // 노트를 열면 서버가 last_opened_at 을 갱신한다(외부 지도 호출은 없다).
  async getNote(noteId: number): Promise<{ note: NoteDetail; stats: LegStat[] }> {
    return toNoteDetail(await requireData<NoteDetailResponse>(notesPath(noteId), {}, "비교 노트 조회 실패"));
  },

  patchNote(noteId: number, patch: NotePatchInput): Promise<NoteSummary> {
    return requireData(notesPath(noteId), jsonInit("PATCH", patch), "비교 노트 저장 실패");
  },

  async deleteNote(noteId: number): Promise<void> {
    await request<unknown>(notesPath(noteId), jsonInit("DELETE"), "비교 노트 삭제 실패");
  },

  addDestination(noteId: number, input: DestinationInput): Promise<Destination> {
    return requireData(`${notesPath(noteId)}/destinations`, jsonInit("POST", input), "목적지 추가 실패");
  },

  patchDestination(noteId: number, destinationId: number, patch: DestinationPatch): Promise<Destination> {
    return requireData(childPath(noteId, "destinations", destinationId), jsonInit("PATCH", patch), "목적지 저장 실패");
  },

  async deleteDestination(noteId: number, destinationId: number): Promise<void> {
    await request<unknown>(childPath(noteId, "destinations", destinationId), jsonInit("DELETE"), "목적지 삭제 실패");
  },

  addCandidate(noteId: number, input: CandidateInput): Promise<Candidate> {
    return requireData(`${notesPath(noteId)}/candidates`, jsonInit("POST", input), "후보지 추가 실패");
  },

  patchCandidate(noteId: number, candidateId: number, patch: CandidatePatch): Promise<Candidate> {
    return requireData(childPath(noteId, "candidates", candidateId), jsonInit("PATCH", patch), "후보지 저장 실패");
  },

  async deleteCandidate(noteId: number, candidateId: number): Promise<void> {
    await request<unknown>(childPath(noteId, "candidates", candidateId), jsonInit("DELETE"), "후보지 삭제 실패");
  },

  // 저장된 구간 통계만 읽는다. 노트를 열지 않으므로 last_opened_at 은 갱신되지 않는다.
  getStats(noteId: number): Promise<LegStat[]> {
    return requireData(`${notesPath(noteId)}/stats`, {}, "구간 통계 조회 실패");
  },

  measureNow(noteId: number): Promise<MeasureNowResult> {
    return requireData(`${notesPath(noteId)}/measure-now`, jsonInit("POST"), "지금 측정 실패");
  },
};
