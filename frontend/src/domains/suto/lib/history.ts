import type { SutoHistoryEntry, SutoItem } from "../types";
import { DECISION_LABELS } from "./ledger";

// 항목 변경 이력(suto_item_history) 한 줄을 "라벨: 이전 → 새 값" 줄들로. 오너 표시 변경은 _mark 안에 있다(V61).

export interface HistoryChange {
  label: string;
  before: string;
  after: string;
  long: string; // 긴 새 값(남긴 글·당첨 판정 사유)은 줄 아래 상자로
}

// 장부 열 이름에 맞춘 짧은 이름. 없는 키는 키 그대로
const LABELS: Record<string, string> = {
  status: "상태", rstate: "발표 상태", end: "마감", result: "발표", how: "발표 구분", at: "응모일", by: "처리 주체", task: "한 일",
  what: "남긴 글", value: "추정 가치", platform: "플랫폼", win: "당첨 판정", owner: "오너 판정", prize: "경품", winners: "당첨자 수",
  host: "주최", link: "응모 페이지", type: "응모 형태",
  _title: "제목", _url: "링크", _ext_key: "키", _category: "분류", _area: "지역", _start_date: "시작일",
  _end_date: "종료일", _removed_at: "목록에서 빠짐",
  "_mark.status": "오너 결정", "_mark.memo": "메모", "_mark.req_state": "요청", "_mark.req_result": "처리 결과",
  "_mark.data": "표시 데이터",
};
// data.led 는 자동화의 장부 원본(응모할 때마다 먼저 쓰고, 회차 끝에 겉 칸 what·task 등으로 옮김) — 이력 줄로는 안 보임
const HIDDEN = ["led"];
const LONG = 40;
const NONE = "없음";

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const cut = (s: string) => (s.length > 20 ? `${s.slice(0, 20)}…` : s);

function text(key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return NONE;
  if (key === "win") return isObj(v) && typeof v.state === "string" && v.state ? v.state : NONE;
  if (key === "owner") return isObj(v) && typeof v.win === "string" && v.win ? v.win : NONE;
  if (key === "_mark.status" && typeof v === "string") return DECISION_LABELS[v as keyof typeof DECISION_LABELS] ?? v;
  if (typeof v === "number") return `${v.toLocaleString("ko-KR")}${key === "value" ? "원" : ""}`;
  if (typeof v === "string") {
    // 값 전체가 날짜일 때만: 2026-12-15 → 12.15, 2026-12-18 15:20 → 12.18 15:20.
    // 오프셋이 붙은 시각(_removed_at 등)은 DB 세션 시간대로 적히니 KST 로 바꾼다
    const m = /^\d{4}-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?)?(Z|[+-]\d\d:?\d\d)?$/.exec(v);
    if (!m) return v;
    if (m[4]) return historyTime(v).replace("/", ".");
    return `${m[1]}.${m[2]}${m[3] ? ` ${m[3]}` : ""}`;
  }
  if (isObj(v) && !Object.keys(v).length) return NONE;
  return JSON.stringify(v);
}

export function historyChanges(e: SutoHistoryEntry): HistoryChange[] {
  const flat = (o: Record<string, unknown>) => {
    const { _mark, ...rest } = o;
    return isObj(_mark) ? { ...rest, ...Object.fromEntries(Object.entries(_mark).map(([k, v]) => [`_mark.${k}`, v])) } : rest;
  };
  const b = flat(e.before);
  const a = flat(e.after);
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !HIDDEN.includes(k)).map((k) => {
    const after = text(k, a[k]);
    const v = a[k];
    // 판정 사유(봇 why, 오너 why·기한)는 줄 아래 상자로
    const why = k === "win" && isObj(v) && typeof v.why === "string" ? v.why
      : k === "owner" && isObj(v) ? [v.why, v.due && `기한 ${v.due}`].filter((x) => typeof x === "string" && x).join(" · ") : "";
    const long = why || (after.length > LONG ? after : "");
    return { label: LABELS[k] ?? k, before: cut(text(k, b[k])), after: long && !why ? "" : after, long };
  });
}

// 타임라인에 보일 줄. 숨긴 키(led)만 바뀐 회차는 빼고 몇 번인지만 센다
export function historyView(entries: SutoHistoryEntry[]): { shown: { e: SutoHistoryEntry; changes: HistoryChange[] }[]; ledOnly: number } {
  const shown = entries.map((e) => ({ e, changes: historyChanges(e) })).filter((x) => x.changes.length);
  return { shown, ledOnly: entries.length - shown.length };
}

// changed_at 은 UTC Instant. KST 는 서머타임이 없어 +9시간으로 충분하다
export function historyTime(iso: string): string {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// 아티팩트에서 DB 로 옮긴 시각(2026-12-18 13:04~13:13). 그 전에 있던 항목은 first_seen_at 이 옮긴 시각이다
const DB_SINCE = Date.parse("2026-12-18T13:20:00+09:00");

export const historyStart = (item: SutoItem): string =>
  Date.parse(item.first_seen_at) < DB_SINCE
    ? "DB로 옮김 — 이 전의 변경은 기록이 없어요"
    : "처음 수집";
