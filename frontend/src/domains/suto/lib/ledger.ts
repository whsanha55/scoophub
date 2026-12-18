import type { SutoItem } from "../types";
import { addDays, daysBetween, num, str } from "./board";

// 슈투 응모 장부(오너 전용) — 아티팩트 ledger.html 을 옮김. 컬럼 매핑은 suto-event boards/suto.json
// (id→ext_key, link→url, type→category). 마감·발표 날짜는 data 에 있다.

export const LEDGER_STATUSES = ["후보", "응모완료", "넘김", "보류", "확인 필요", "당첨", "낙첨", "확인 불가", "버림"];
const DONE = ["응모완료", "확인 필요", "당첨", "낙첨", "확인 불가"]; // 응모한 건(발표 결과와 상관없이)
export const LEDGER_DEFAULT_STATUSES = ["응모완료", "넘김", "당첨"];
export const LEDGER_PAGE = 60;

// ledger.html:172-182 기간
export const LEDGER_WHEN: [string, string][] = [
  ["", "기간 전체"], ["a1", "응모: 오늘"], ["a7", "응모: 최근 7일"], ["a30", "응모: 최근 30일"],
  ["r0", "발표: 오늘"], ["r7", "발표: 7일 안"], ["rp", "발표: 지남(미확인)"],
  ["e7", "마감: 7일 안"], ["open", "마감: 안 지남"], ["redo", "다시 볼 버림(마감 전·오너 결정 전)"],
];

// 마크 status 값(API) → 버튼 글. ledger.html:364-367
export type Decision = "did" | "skip" | "bot";
export const DECISION_LABELS: Record<Decision, string> = { did: "내가 했어요", skip: "안 할래요", bot: "봇이 해 줘" };
const DECISIONS: [Decision, string][] = [["did", "내가 했어요"], ["skip", "안 할래요"], ["bot", "봇이 해 줘"]];
const CAND_DECISIONS: [Decision, string][] = [["skip", "제외"]];
const REDO_DECISIONS: [Decision, string][] = [["did", "내가 했어요"], ["bot", "봇이 해 줘"], ["skip", "안 볼래요"]];

export interface LedgerRow {
  item: SutoItem;
  wrId: string;
  title: string;
  host: string;
  platform: string;
  link: string;
  task: string;
  what: string;
  prize: string;
  winners: string;
  value: number | null;
  end: string;
  result: string;
  rstate: string;
  status: string;
  by: string;
  at: string;
  winState: string;
  winWhy: string;
  winLook: string;
}

export function toLedgerRow(item: SutoItem): LedgerRow {
  const d = item.data;
  const win = d.win && typeof d.win === "object" ? (d.win as Record<string, unknown>) : {};
  return {
    item,
    wrId: item.ext_key,
    title: item.title,
    host: str(d.host),
    platform: str(d.platform),
    link: item.url ?? "",
    task: str(d.task),
    what: str(d.what),
    prize: str(d.prize),
    winners: str(d.winners),
    value: num(d.value),
    end: str(d.end),
    result: str(d.result),
    rstate: str(d.rstate),
    status: str(d.status),
    by: str(d.by),
    at: str(d.at),
    winState: str(win.state),
    winWhy: str(win.why),
    winLook: str(win.look),
  };
}

// ledger.html:346 슈투 글 링크(원래 주소는 일부 행에만 있어 글 번호로 만든다)
export const sutoUrl = (r: LedgerRow): string => `https://www.suto.co.kr/cpevent/${encodeURIComponent(r.wrId)}`;

// ledger.html:214 봇 규칙으로 버린 마감 전 건 — 오너가 다시 볼 대상
export const isRedo = (r: LedgerRow, today: string): boolean =>
  r.status === "버림" && (!r.end || r.end >= today) && !/오너/.test(r.what);

// ledger.html:262-272 오너 할 일: 마감 전 넘김·보류. 종류는 봇이 남긴 사유(what)로, 위에서부터 먼저 맞는 것
export const TODO_CATS: [string, RegExp][] = [
  ["앱 설치", /앱/],
  ["보안문자·문자 인증", /캡차|보안문자|인증번호|OTP/],
  ["사이트 로그인", /로그인/],
  ["인스타 응모 실패", /apply/],
  ["AI 응모 금지", /AI 에이전트|매크로|자동응모|AI 댓글/],
  ["기타", /(?:)/],
];
export const catOf = (r: LedgerRow): string => (r.status === "보류" ? "보류" : TODO_CATS.find(([, re]) => re.test(r.what))![0]);
export const isTodo = (r: LedgerRow, today: string): boolean => (r.status === "넘김" || r.status === "보류") && (!r.end || r.end >= today);

// 종류별 묶음(종류 순서 → 보류 마지막), 안에서는 마감 가까운 순
export function todoGroups(rows: LedgerRow[], today: string): [string, LedgerRow[]][] {
  const g = new Map<string, LedgerRow[]>();
  for (const r of rows.filter((x) => isTodo(x, today))) g.set(catOf(r), [...(g.get(catOf(r)) ?? []), r]);
  return [...TODO_CATS.map(([k]) => k), "보류"].filter((k) => g.has(k))
    .map((k) => [k, g.get(k)!.sort((a, b) => ((a.end || "9") > (b.end || "9") ? 1 : -1))]);
}

export function dday(date: string, today: string): string {
  const n = date ? daysBetween(today, date) : null;
  return n === null || n < 0 ? "" : n === 0 ? "오늘" : `D-${n}`;
}

// ledger.html:503 마감 지난 후보는 숨김
export const ledgerVisible = (rows: LedgerRow[], today: string): LedgerRow[] =>
  rows.filter((r) => !(r.status === "후보" && r.end && r.end < today));

// ledger.html:154-165, 227-241 요약 타일과 누르면 걸리는 필터(ledger.html:459-461)
export interface LedgerPreset {
  key: string;
  label: string;
  statuses: string[];
  when: string;
  count: (rows: LedgerRow[], today: string) => number;
}

const atDay = (r: LedgerRow) => r.at.slice(0, 10);
const done = (rows: LedgerRow[]) => rows.filter((r) => DONE.includes(r.status));
export const LEDGER_PRESETS: LedgerPreset[] = [
  { key: "today", label: "오늘 응모", statuses: DONE, when: "a1", count: (rs, t) => done(rs).filter((r) => atDay(r) === t).length },
  { key: "week", label: "최근 7일 응모", statuses: DONE, when: "a7", count: (rs, t) => done(rs).filter((r) => atDay(r) >= addDays(t, -6)).length },
  { key: "total", label: "응모 전체", statuses: DONE, when: "", count: (rs) => done(rs).length },
  { key: "rtoday", label: "오늘 발표", statuses: DONE, when: "r0", count: (rs, t) => done(rs).filter((r) => r.result === t).length },
  {
    key: "rweek", label: "7일 안에 발표", statuses: DONE, when: "r7",
    count: (rs, t) => done(rs).filter((r) => r.result && r.result >= t && r.result <= addDays(t, 7)).length,
  },
  { key: "cand", label: "응모 후보", statuses: ["후보"], when: "", count: (rs) => rs.filter((r) => r.status === "후보").length },
  { key: "todo", label: "오너 할 일", statuses: ["넘김"], when: "open", count: (rs, t) => rs.filter((r) => r.status === "넘김" && (!r.end || r.end >= t)).length },
  { key: "redo", label: "다시 볼 버림", statuses: ["버림"], when: "redo", count: (rs, t) => rs.filter((r) => isRedo(r, t)).length },
  { key: "ask", label: "당첨 확인 필요", statuses: ["확인 필요"], when: "", count: (rs) => rs.filter((r) => r.status === "확인 필요").length },
  { key: "win", label: "당첨", statuses: ["당첨"], when: "", count: (rs) => rs.filter((r) => r.status === "당첨").length },
];

export type LedgerSortKey = "title" | "value" | "status" | "at" | "end" | "result";

export interface LedgerFilter {
  statuses: string[];
  cat: string; // 오너 할 일 종류를 누르면 상태 칩 대신 그 종류만(ledger.html:314)
  platform: string;
  when: string;
  q: string;
  sortKey: LedgerSortKey;
  sortDir: 1 | -1;
}

export const LEDGER_DEFAULT: LedgerFilter = {
  statuses: LEDGER_DEFAULT_STATUSES, cat: "", platform: "", when: "", q: "", sortKey: "at", sortDir: -1,
};

// ledger.html:313-331
function pass(r: LedgerRow, f: LedgerFilter, t: string): boolean {
  if (f.cat ? !(isTodo(r, t) && catOf(r) === f.cat) : !f.statuses.includes(r.status)) return false;
  if (f.platform && r.platform !== f.platform) return false;
  const a = atDay(r);
  const w = f.when;
  if (w === "a1" && a !== t) return false;
  if (w === "a7" && !(a && a >= addDays(t, -6))) return false;
  if (w === "a30" && !(a && a >= addDays(t, -29))) return false;
  if (w === "r0" && r.result !== t) return false;
  if (w === "r7" && !(r.result && r.result >= t && r.result <= addDays(t, 7))) return false;
  if (w === "rp" && !(r.result && r.result < t && r.rstate === "미발표")) return false;
  if (w === "e7" && !(r.end && r.end >= t && r.end <= addDays(t, 7))) return false;
  if (w === "open" && !(!r.end || r.end >= t)) return false;
  if (w === "redo" && !isRedo(r, t)) return false;
  const q = f.q.trim().toLowerCase();
  return !q || [r.title, r.host, r.prize, r.what].join(" ").toLowerCase().includes(q);
}

// ledger.html:338-341 정렬: 빈 값은 방향과 상관없이 뒤로, 같으면 나중에 들어온 것 먼저
export function ledgerView(rows: LedgerRow[], f: LedgerFilter, today: string): LedgerRow[] {
  const val = (r: LedgerRow): string | number => r[f.sortKey] ?? "";
  return rows.filter((r) => pass(r, f, today)).sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x === y) return b.item.id - a.item.id;
    if (x === "") return 1;
    if (y === "") return -1;
    return (x > y ? 1 : -1) * f.sortDir;
  });
}

// ledger.html:368-371 결정 버튼이 붙는 행과 버튼. null 이면 버튼 없음.
export function decisionsFor(r: LedgerRow, today: string): [Decision, string][] | null {
  const decided = !!r.item.mark?.status;
  if (r.status === "후보") return CAND_DECISIONS;
  if (r.status === "버림") return isRedo(r, today) || decided ? REDO_DECISIONS : null;
  if (r.status === "넘김" || r.status === "보류") return DECISIONS;
  return null;
}

// 설정 스위치(ledger.html:395-454). 페이지는 suto/req({키: {v, at}})만 쓰고, 자동화가 반영한 뒤
// suto/now(현재값 + applied{키: 반영한 요청 at} + ig_next epoch초 + ig_open)를 쓴다. 스위치 켜짐 = 값이 false
export type LedgerReq = Record<string, { v: unknown; at: string }>;
export type LedgerNow = Record<string, unknown> & { applied?: Record<string, string> };
export const LEDGER_SWITCHES: [key: string, label: string, tip: string][] = [
  ["tag_off", "친구 태그", "끄면: 친구 태그가 필수인 이벤트는 봇이 응모하지 않고 '오너 할 일'(디스코드 카드 + 슈투 임시저장)로 넘겨요. 주최 계정 태그나 태그가 필요 없는 이벤트는 그대로 응모해요. 켜면 다시 지인 1명을 태그해 응모해요. 디스코드에 '태그 꺼'/'태그 켜'라고 써도 돼요."],
  ["ig_paused", "인스타 응모", ""],
];
export const IG_STEP = 1800; // 30분

const objOf = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const ledgerNowOf = (v: unknown): LedgerNow | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as LedgerNow) : null);
export const ledgerReqOf = (v: unknown): LedgerReq => objOf(v) as LedgerReq;

// 아직 반영 안 된 요청이면 그 값, 아니면 현재값
export function switchState(key: string, now: LedgerNow, req: LedgerReq): { on: boolean; pending: boolean } {
  const r = req[key];
  const pending = !!r && r.at !== now.applied?.[key] && r.v !== now[key];
  return { on: !(pending ? r.v : now[key]), pending };
}

// 아직 반영 안 된 다음 묶음 요청(epoch초) 또는 null
export function igPending(now: LedgerNow, req: LedgerReq): number | null {
  const r = req.ig_next;
  return r && r.at !== now.applied?.ig_next && typeof r.v === "number" ? r.v : null;
}

// 누를 때마다 쌓이고, 이미 지난 시각이면 지금부터(ledger.html:443-445)
export function igShifted(now: LedgerNow, req: LedgerReq, nowSec: number, delta: number): number {
  const base = igPending(now, req) ?? num(now.ig_next) ?? 0;
  return Math.max(base, nowSec) + delta;
}

const hhmm = (t: Date) => `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;

// ledger.html:403-422 " · 마지막 어제 21:10 · 다음 묶음 22:30". 회차·묶음 끝에만 갱신되니 지났으면 "곧"
export function igNextText(now: LedgerNow, at: Date): string {
  if (now.ig_open) return " · 마지막 지금 진행 중";
  let out = "";
  const last = str(now.ig_last);
  if (last) {
    const [d = "", hm = ""] = last.split(" ");
    const day = (ms: number) => new Date(ms).toLocaleDateString("sv-SE");
    out += ` · 마지막 ${d === day(at.getTime()) ? "" : d === day(at.getTime() - 864e5) ? "어제 " : `${d.slice(5)} `}${hm}`;
  }
  const next = num(now.ig_next);
  if (next === null) return out;
  const t = new Date(next * 1000);
  if (t <= at) return `${out} · 다음 묶음 곧`;
  const day = t.toDateString() === at.toDateString() ? "" : "내일 ";
  const h = t.getHours();
  return `${out} · 다음 묶음 ${day}${h >= 2 && h < 6 ? "06:00 이후" : hhmm(t)}`; // 02~05시는 인스타 자동화 쉼
}

export const igPendingText = (p: number, at: Date): string => (p * 1000 <= at.getTime() ? "바로" : `${hhmm(new Date(p * 1000))}로`);
