// /api/diagnosis 클라이언트. 응답은 ApiResponse 래핑이라 여기서 언랩하고, 오류 메시지는 서버의 detail 을 쓴다.
// 화면 컴포넌트는 HTTP 상태를 해석하지 않는다.
import type { ApiResponse } from "@/shared/types";
import type { DiagnosisItem, DiagnosisReport } from "../types";

// 에러 응답은 legacy 호환 {"detail": "..."} 라서 ApiResponse 의 error 와 함께 둘 다 본다.
type Envelope<T> = Partial<ApiResponse<T>> & { detail?: unknown };

export async function fetchDiagnosis(): Promise<DiagnosisReport> {
  let res: Response;
  try {
    res = await fetch("/api/diagnosis");
  } catch {
    // 오프라인·프록시 불통 — 브라우저의 영문("Failed to fetch") 대신 우리말 안내로
    throw new Error("자가진단 조회 실패 (네트워크 오류)");
  }
  const body = (await res.json().catch(() => null)) as Envelope<DiagnosisReport> | null;
  // 로그인(401)·권한(403) 오류는 본문과 무관하게 우리말 안내로 바꾼다 — 서버나 인증 프록시가 영문 본문을 보내도
  // 사용자에게는 같은 안내가 보여야 한다.
  if (res.status === 401) throw new Error("로그인이 필요합니다");
  if (res.status === 403) throw new Error("시스템 관리는 관리자만 사용할 수 있습니다");
  if (!res.ok || body?.success !== true || body.data === null || body.data === undefined) {
    const message = body?.error?.message ?? (typeof body?.detail === "string" ? body.detail : null);
    throw new Error(message ?? `자가진단 조회 실패 (HTTP ${res.status})`);
  }
  return body.data;
}

export type DiagnosisBadge = "정상" | "실패" | "미판단";

// 판단할 데이터가 없는 항목(judged=false)은 실패도 아니지만 정상으로 보이면 안 된다 — 중립적인 미판단으로 둔다.
export function diagnosisBadge(item: Pick<DiagnosisItem, "passed" | "judged">): DiagnosisBadge {
  if (!item.judged) return "미판단";
  return item.passed ? "정상" : "실패";
}
