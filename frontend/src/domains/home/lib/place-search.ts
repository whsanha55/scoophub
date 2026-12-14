// 장소 검색 결과를 검색어에 묶는 규칙. 훅의 효과·상태는 node:test 로 돌릴 수 없어서, 늦은 응답을 거르는 판단만
// 여기 두고 훅(use-place-search)은 이 함수가 고른 결과를 보인다.
import type { Place } from "../types";

// 끝난 검색 한 건의 결과. 요청할 때의 검색어에 묶어 둔다.
export interface PlaceSearchOutcome {
  query: string;
  places: Place[];
  error: string | null;
}

// 입력칸의 검색어로 찾은 결과만 돌려준다. 늦게 도착한 옛 검색어의 결과·오류는 검색어가 달라서 걸러진다 —
// 입력이 바뀌어도 디바운스 동안에는 옛 요청이 아직 "현재 검색어"의 요청이라, 그 응답이 새 검색어 아래에 보일 수 있다.
export function outcomeFor(outcome: PlaceSearchOutcome | null, query: string): PlaceSearchOutcome | null {
  if (outcome === null || outcome.query !== query.trim()) return null;
  return outcome;
}
