// 비교 노트 목록 순서.
import type { NoteSummary } from "../types";

// 노트를 연 시각(밀리초). 한 번도 안 연 노트는 null, 읽을 수 없는 시각은 0(맨 아래)이다.
function openedAt(note: NoteSummary): number | null {
  if (note.last_opened_at === null) return null;
  const time = Date.parse(note.last_opened_at);
  return Number.isNaN(time) ? 0 : time;
}

// 한 번도 안 연 노트(방금 만든 노트)는 id 큰 순으로 맨 위에, 그 다음에는 최근에 연 노트가 위로 오도록
// 새 배열로 돌려준다(입력 배열은 바꾸지 않는다). 응답에는 수정 시각이 없어서 만든 순서는 id 로 본다.
export function recentFirst(notes: NoteSummary[]): NoteSummary[] {
  return [...notes].sort((a, b) => {
    const aTime = openedAt(a);
    const bTime = openedAt(b);
    if (aTime === null || bTime === null) {
      if (aTime === bTime) return b.id - a.id;
      return aTime === null ? -1 : 1;
    }
    return bTime - aTime || b.id - a.id;
  });
}
