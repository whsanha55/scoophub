// 저장한 변경 뒤 구간 통계(stats)를 다시 읽는 규칙. 훅의 요청·타이머는 node:test 로 돌릴 수 없어서 판단만 여기 둔다.
import type { CandidatePatch, DestinationPatch } from "../types";

// 변경 본문이 구간 통계와 관련이 있는가. 메모만 담은 변경은 서버가 측정·점수에 쓰는 값을 건드리지 않으니
// 다시 읽지 않는다. 빈 본문은 "모른다"로 보고 다시 읽는다.
export function affectsStats(patch: CandidatePatch | DestinationPatch): boolean {
  const keys = Object.keys(patch);
  return keys.length === 0 || keys.some((key) => key !== "memo");
}
