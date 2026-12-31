import type { SutoAction, SutoActionCount, SutoActionEvent, SutoActionType } from "../types";
import { addDays } from "./board";

// 응모 행동 기록(suto_action) 표시 규칙. 타입 이름은 서버(suto_action_type)가 준다.

export const RESULT_LABELS: Record<SutoAction["result"], string> = { ok: "됨", already: "이미 되어 있음", fail: "안 됨", unsure: "확인 안 됨" };
export const SOURCE_LABELS: Record<SutoAction["source"], string> = { script: "스크립트", agent: "봇", owner: "오너" };

const PLATFORM_LABELS: Record<string, string> = {
  instagram: "인스타그램", threads: "스레드", facebook: "페이스북", x: "X", tiktok: "틱톡", youtube: "유튜브",
  naver_blog: "네이버 블로그", kakao: "카카오톡", sms: "문자", form: "폼", web: "웹",
};
export const platformLabel = (platform: string) => PLATFORM_LABELS[platform] ?? platform;

export const actionTitle = (types: SutoActionType[], action: unknown) => types.find((t) => t.action === action)?.title ?? String(action);

// 상세를 한 줄로. 앞에 올 키만 순서를 정하고 나머지는 있는 대로 붙인다
const FIRST = ["account", "kind", "text", "message", "to", "fields", "site", "method", "note"];

export function actionDetail(detail: Record<string, unknown>, types: SutoActionType[]): string {
  const rank = (k: string) => (FIRST.includes(k) ? FIRST.indexOf(k) : FIRST.length);
  return Object.entries(detail)
    .filter(([, v]) => v !== null && v !== "" && v !== false && !(Array.isArray(v) && !v.length))
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([k, v]) => {
      if (k === "account") return `@${v}`;
      if (k === "fields") return `항목: ${Array.isArray(v) ? v.join(", ") : v}`;
      if (k === "after") return `직전 행동: ${actionTitle(types, v)}`;
      if (k === "via") return v === "phone" ? "폰에서" : String(v);
      if (k === "photo") return "사진 첨부";
      if (k === "consent") return "수집 동의";
      return Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v);
    })
    .join(" · ");
}

// 고른 기간의 숫자. 팔로우·좋아요는 새로 누른 것만, 댓글은 게시를 확인 못 한 것도 센다(실제로 달렸을 수 있음)
export function actionTotals(counts: SutoActionCount[], platform: string) {
  const sum = (action: string, results?: SutoAction["result"][]) =>
    counts
      .filter((c) => c.action === action && (!platform || c.platform === platform) && (!results || results.includes(c.result)))
      .reduce((n, c) => n + c.count, 0);
  return [
    { label: "새 팔로우", value: sum("follow", ["ok"]) },
    { label: "좋아요", value: sum("like", ["ok"]) },
    { label: "댓글", value: sum("comment", ["ok", "unsure"]) },
    { label: "제한 화면", value: sum("blocked"), alert: true },
  ];
}

// 이벤트 한 줄에 놓는 행동 이름: 된 것은 이름만, 아니면 결과를 붙인다
export const stepLabel = (types: SutoActionType[], a: SutoAction) =>
  a.action === "blocked" || a.result === "ok" ? actionTitle(types, a.action)
    : `${actionTitle(types, a.action)} ${a.result === "already" ? "이미" : RESULT_LABELS[a.result]}`;

// 기간(YYYY-MM-DD, 양 끝 포함). 비면 그쪽은 제한 없음
export interface Period {
  from: string;
  to: string;
}

// 시작일을 고르면 그 하루, 종료일을 고르면 기간(시작일보다 앞이면 그 하루)
export const pickFrom = (day: string): Period => ({ from: day, to: day });
export const pickTo = (period: Period, day: string): Period => ({ from: day && period.from > day ? day : period.from, to: day });

export const periods = (today: string): { label: string; period: Period }[] => [
  { label: "오늘", period: pickFrom(today) },
  { label: "어제", period: pickFrom(addDays(today, -1)) },
  { label: "최근 7일", period: { from: addDays(today, -6), to: today } },
  { label: "전체", period: { from: "", to: "" } },
];

// 플랫폼별 응모완료 건수, 많은 것부터
export function platformCounts(events: SutoActionEvent[]) {
  const groups = Map.groupBy(events.filter((e) => e.completed), (e) => e.platform);
  return [...groups].map(([platform, list]) => ({ platform, count: list.length })).sort((a, b) => b.count - a.count);
}

// 받은 순서(최신부터)대로 날짜별 묶음. 응모 건수는 응모완료만 센다
export function eventDays(events: SutoActionEvent[]) {
  return [...Map.groupBy(events, (e) => e.day)].map(([day, list]) => ({
    day,
    events: list,
    applied: list.filter((e) => e.completed).length,
    actions: list.reduce((n, e) => n + e.actions.length, 0),
    missing: list.filter((e) => !e.actions.length).length,
  }));
}
