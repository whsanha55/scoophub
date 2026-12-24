export interface ToneforgeSituation {
  id: number;
  name: string;
  description: string;
  version_no: number; // 지금 버전
  remaining_count: number; // 지금 버전에서 체크하지 않은 카드
  answered_count: number; // 모든 버전에서 체크한 카드
}

export interface ToneforgeSituationInput {
  name: string;
  description: string;
}

export interface ToneforgeVersion {
  id: number;
  version_no: number;
  body: string;
  change_note: string;
  created_at: string;
  answered_count: number;
  picked_count: number;
  candidate_count: number; // 체크한 카드 × 5
  picked_percent: number;
  custom_count: number;
  rejected_count: number;
}

export interface ToneforgeCandidate {
  id: number;
  position: number; // 1~5
  text: string;
  is_picked: boolean;
}

export interface ToneforgeRound {
  id: number;
  situation_id: number;
  situation_name: string;
  version_no: number;
  prompt: string;
  candidates: ToneforgeCandidate[];
  custom_text: string | null; // null = 6번을 고르지 않음
  memo: string;
  answered_at: string | null; // null = 아직 체크하지 않음
}

export interface ToneforgeAnswer {
  candidate_ids: number[];
  custom_text: string | null;
  memo: string;
}

// 저장하기 전 화면의 답. 6번을 풀어도 쓴 글(customText)은 남는다
export interface ToneforgeDraft {
  pickedIds: number[];
  customPicked: boolean;
  customText: string;
  memo: string;
}
