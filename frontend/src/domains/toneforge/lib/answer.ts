import type { ToneforgeAnswer, ToneforgeDraft, ToneforgeRound } from "../types";

export function draftOf(round: ToneforgeRound): ToneforgeDraft {
  return {
    pickedIds: round.candidates.filter((c) => c.is_picked).map((c) => c.id),
    customPicked: round.custom_text !== null,
    customText: round.custom_text ?? "",
    memo: round.memo,
  };
}

export function togglePick(draft: ToneforgeDraft, candidateId: number): ToneforgeDraft {
  const pickedIds = draft.pickedIds.includes(candidateId)
    ? draft.pickedIds.filter((id) => id !== candidateId)
    : [...draft.pickedIds, candidateId];
  return { ...draft, pickedIds };
}

// 6번은 글을 쓰면 체크되고 지우면 풀린다
export function writeCustom(draft: ToneforgeDraft, customText: string): ToneforgeDraft {
  return { ...draft, customText, customPicked: customText.trim() !== "" };
}

export function answerOf(draft: ToneforgeDraft): ToneforgeAnswer {
  return {
    candidate_ids: draft.pickedIds,
    custom_text: draft.customPicked ? draft.customText.trim() : null,
    memo: draft.memo,
  };
}

export function saveLabel(draft: ToneforgeDraft): string {
  return draft.pickedIds.length > 0 || draft.customPicked ? "저장하고 다음" : "전부 별로, 다음";
}

// 처음 보일 카드: 체크하지 않은 첫 카드. 없으면 맨 끝(= 다 봤음)
export function firstUnanswered(rounds: ToneforgeRound[]): number {
  const index = rounds.findIndex((r) => r.answered_at === null);
  return index === -1 ? rounds.length : index;
}
