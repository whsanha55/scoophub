// 저장한 변경 뒤 구간 통계(stats)를 다시 읽는 규칙. 훅의 요청·타이머는 node:test 로 돌릴 수 없어서 판단만 여기 둔다.
import type { CandidatePatch, DestinationPatch } from "../types";

// 변경 본문이 구간 통계와 관련이 있는가. 메모만 담은 변경은 서버가 측정·점수에 쓰는 값을 건드리지 않으니
// 다시 읽지 않는다. 빈 본문은 "모른다"로 보고 다시 읽는다.
export function affectsStats(patch: CandidatePatch | DestinationPatch): boolean {
  const keys = Object.keys(patch);
  return keys.length === 0 || keys.some((key) => key !== "memo");
}

// 수정 본문이 서버의 다시 측정을 부르는가. 서버는 목적지·후보지를 추가하거나 위치(좌표)가 바뀌거나 목적지의 이동 수단이
// 바뀌면 응답 뒤에 비동기로 그 구간을 다시 잰다(대중교통 "지금 측정", 자차 예측 — 기획서 4.1·5.7절).
// 수정 본문은 저장된 값과 다른 키만 담으므로(lib/forms) 해당 키가 있으면 바뀐 것이다. 추가는 본문이 아니라
// 추가 요청 자체가 늘 다시 잰다.
export function destinationPatchRemeasures(patch: DestinationPatch): boolean {
  return patch.lat !== undefined || patch.lng !== undefined || patch.mode !== undefined;
}

export function candidatePatchRemeasures(patch: CandidatePatch): boolean {
  return patch.lat !== undefined || patch.lng !== undefined;
}

// 다시 잰 결과를 읽는 시점(ms). 응답은 측정보다 먼저 오니 잠시 뒤 두 번 다시 읽는다 — 첫 시점의 읽기가 끝나기
// 전까지 화면은 "측정 갱신 중"으로 알린다.
export const STATS_REREAD_DELAYS_MS = [3000, 10000];
