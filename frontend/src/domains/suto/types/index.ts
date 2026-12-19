export type SutoBoardId = "housing" | "line2" | "date" | "travel" | "suto";

export interface SutoBoard {
  board: SutoBoardId;
  title: string;
  updated_at: string | null;
  // 오너 목록에만 있다
  is_public?: boolean;
  hidden?: boolean;
  error_count?: number;
}

export interface SutoMark {
  status: string | null;
  memo: string;
  req_state: string | null;
  req_result: string | null;
  marked_at: string;
  processed_at: string | null;
  data: Record<string, unknown>;
}

export interface SutoItem {
  id: number;
  ext_key: string;
  is_manual: boolean;
  title: string;
  url: string | null;
  category: string | null;
  area: string | null;
  start_date: string | null;
  end_date: string | null;
  first_seen_at: string;
  data: Record<string, unknown>;
  // 공개 조회에서는 항상 null
  mark: SutoMark | null;
}

export interface SutoBoardItems {
  board: SutoBoardId;
  title: string;
  updated_at: string | null;
  settings: Record<string, unknown>;
  items: SutoItem[];
}

export interface SutoBoardError {
  id: number;
  source: string;
  message: string;
  occurred_at: string;
}

// 항목 변경 한 줄(최신부터). before·after 는 바뀐 키만, 공통 컬럼은 _title 처럼 _ 접두, 오너 표시는 _mark 안
export interface SutoHistoryEntry {
  changed_at: string;
  by: "auto" | "owner"; // auto = 맥미니 자동화
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface SutoVerdictInput {
  win: "당첨" | "낙첨" | "미정";
  why?: string;
  due?: string;
}

export interface SutoMarkInput {
  status: string | null;
  memo?: string;
  data?: Record<string, unknown>; // 기존 data 에 합친다(데이트 calReq 등)
}
