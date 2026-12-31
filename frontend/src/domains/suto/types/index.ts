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
  action_count?: number; // 응모 행동 기록 수(오너 조회에서만)
}

export interface SutoBoardItems {
  board: SutoBoardId;
  title: string;
  updated_at: string | null;
  settings: Record<string, unknown>;
  view: string | null; // 적용한 보기. 장부를 status·q 로 조회하면 null
  items: SutoItem[];
}

// 보기 칩 하나(건수는 보드 전체 기준, 서버가 센다)
export interface SutoView {
  key: string;
  label: string;
  count: number;
  live_count: number; // 지난 것·패스를 뺀 건수(데이트만 count 와 다르다)
}

// 보드 요약: 보기 칩(첫째가 기본), 장부 상태 칩, 요약 숫자(값은 화면에 그대로)
export interface SutoBoardSummary {
  views: SutoView[];
  statuses: SutoView[];
  stats: { label: string; value: string }[];
}

// 항목 조회 조건. 장부는 q(전체 검색) > status(상태 칩, 쉼표) > view 순으로 쓴다
export interface SutoItemQuery {
  view?: string;
  status?: string;
  q?: string;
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

// 서브폰 알림 기록 한 줄(오너 전용). 앱을 모르면 app 은 패키지 이름
export interface SutoPhoneNotice {
  id: number;
  app: string;
  sender: string;
  room: string;
  body: string;
  received_at: string;
  state: "대기" | "보냄" | "안 보냄"; // 디스코드로 보냈는지. 대기 = 자동화가 아직 안 정함
  reason: string;
}

// 응모 행동 기록 한 줄(오너 전용). 장부에 없는 링크면 item_id·item_title 이 null
export interface SutoAction {
  id: number;
  item_id: number | null;
  item_title: string | null;
  acted_at: string;
  platform: string;
  action: string; // SutoActionType.action
  result: "ok" | "already" | "fail" | "unsure";
  source: "script" | "agent" | "owner";
  detail: Record<string, unknown>;
}

// 응모한 이벤트 하나와 거기서 한 행동(한 순서대로). actions 가 비면 응모완료인데 기록이 없는 건
export interface SutoActionEvent {
  item_id: number;
  item_title: string;
  day: string; // at 의 한국 날짜
  at: string; // 응모완료 시각, 완료되지 않았으면 마지막 행동 시각
  platform: string; // 장부의 플랫폼(이벤트마다 하나). 행동한 곳은 actions[].platform
  completed: boolean;
  applied_by: string | null;
  actions: SutoAction[];
}

// 건수는 응모완료만. total·platforms 는 플랫폼 필터와 상관없이 기간 전체이고, platforms 의 합 = total
export interface SutoActionEvents {
  total: number;
  platforms: { platform: string; count: number }[];
  events: SutoActionEvent[];
}

export interface SutoActionType {
  action: string;
  title: string;
  description: string;
}

export interface SutoActionCount {
  platform: string;
  action: string;
  result: SutoAction["result"];
  count: number;
}

export interface SutoActionSummary {
  types: SutoActionType[];
  platforms: string[];
  counts: SutoActionCount[]; // 고른 기간
}
