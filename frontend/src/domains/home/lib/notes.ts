// 비교 노트 목록 순서.
import type { NoteSummary } from "../types";

// 노트를 연 시각. 한 번도 안 연 노트는 수정 시각을 쓰고, 읽을 수 없는 시각은 0(맨 아래)이다.
function lastOpenedAt(note: NoteSummary): number {
  const time = Date.parse(note.last_opened_at ?? note.updated_at);
  return Number.isNaN(time) ? 0 : time;
}

// 최근에 연 노트가 위로 오도록 새 배열로 돌려준다(입력 배열은 바꾸지 않는다).
export function recentFirst(notes: NoteSummary[]): NoteSummary[] {
  return [...notes].sort((a, b) => lastOpenedAt(b) - lastOpenedAt(a));
}
