import type { SutoItem } from "../types";
import { addDays, daysBetween, num, str } from "./board";

// 슈투 응모 장부(오너 전용) — 아티팩트 ledger.html 을 옮김. 컬럼 매핑은 suto-event boards/suto.json
// (id→ext_key, link→url, type→category). 마감·발표 날짜는 data 에 있다.

// 보기·상태 칩·검색은 서버가 거른다(SutoViews.kt). 여기는 받은 행 안의 2차 필터·정렬·표시만.
export const LEDGER_STATUSES = ["후보", "응모완료", "넘김", "보류", "폰 대기", "확인 필요", "당첨", "낙첨", "확인 불가", "버림"];
const DONE = ["응모완료", "확인 필요", "당첨", "낙첨", "확인 불가"]; // 응모한 건(발표 결과와 상관없이)
export const LEDGER_PAGE = 60;

// ledger.html:172-182 기간
export const LEDGER_WHEN: [string, string][] = [
  ["", "기간 전체"], ["a1", "응모: 오늘"], ["a7", "응모: 최근 7일"], ["a30", "응모: 최근 30일"],
  ["r0", "발표: 오늘"], ["r7", "발표: 7일 안"], ["rp", "발표: 지남(미확인)"],
  ["e7", "마감: 7일 안"], ["open", "마감: 안 지남"],
];

// 마크 status 값(API) → 버튼 글. ledger.html:364-367
export type Decision = "did" | "skip" | "bot";
export const DECISION_LABELS: Record<Decision, string> = { did: "내가 했어요", skip: "안 할래요", bot: "봇이 해 줘" };
const DECISIONS: [Decision, string][] = [["did", "내가 했어요"], ["skip", "안 할래요"], ["bot", "봇이 해 줘"]];
const CAND_DECISIONS: [Decision, string][] = [["did", "내가 했어요"], ["skip", "제외"]];
const REDO_DECISIONS: [Decision, string][] = [["did", "내가 했어요"], ["bot", "봇이 해 줘"], ["skip", "안 볼래요"]];

// 플랫폼 빠른 필터(전체 / 인스타 / 인스타 외). 선택 상자와 같은 값(LedgerFilter.platform) 하나를 쓴다
export const INSTA = "인스타그램";
export const NOT_INSTA = "인스타 외"; // 유튜브·블로그·홈페이지 등과 빈 값

export const SUTO_SRC = "슈투";

export interface LedgerRow {
  item: SutoItem;
  order: number | null; // 봇이 몇 번째로 응모할지(후보만, withBotOrder)
  wrId: string;
  title: string;
  host: string;
  platform: string;
  link: string;
  src: string; // 수집한 곳. data.src 가 없으면 슈투
  announce: string; // 발표하는 곳·방법(data.ann). 후보는 수집 초안, 응모한 건은 봇이 원문에서 확인한 것
  how: string; // 당첨을 어떻게 알게 되는지(data.how) "개별 · 문자, DM"·"공개 · 댓글"·"모름". 없으면 모름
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
  winSeen: string; // 봇이 발표를 마지막으로 확인한 날
  winDue: string;
  ann: string; // 발표일 — 없으면 마감일+14일 추정(suto-event wins.py 와 같게)
  annEst: boolean;
  owner: { win: string; why: string; due: string; at: string };
  synced: boolean; // 오너 판정을 자동화가 슈투 응모함에 반영했는지(data.led.sync). 슈투 밖에서 모은 건은 응모함이 없어 늘 true
}

export function toLedgerRow(item: SutoItem): LedgerRow {
  const d = item.data;
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const win = obj(d.win);
  const o = obj(d.owner);
  return {
    item,
    order: null,
    wrId: item.ext_key,
    title: item.title,
    host: str(d.host),
    platform: str(d.platform),
    link: item.url ?? "",
    src: str(d.src) || SUTO_SRC,
    announce: str(d.ann),
    how: str(d.how) || "모름",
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
    winSeen: str(win.seen),
    winDue: str(win.due),
    ann: str(d.result) || (str(d.end) && addDays(str(d.end), 14)),
    annEst: !str(d.result) && !!str(d.end),
    owner: { win: str(o.win), why: str(o.why), due: str(o.due), at: str(o.at) },
    synced: !!str(d.src) || !o.at || o.at === obj(d.led).sync,
  };
}

// 발표 방법에서 맨 앞 날짜가 발표 칸(result)과 같으면 뺀다 — 날짜뿐이면 "". "1월 10일 이내"처럼 뜻이 달라지는 말이 붙으면 그대로
const ANN_DATE = /^[\s[|]*(?:당첨\s*자?\s*)?(?:발표일?)?\s*:?\s*(?:(?:20)?\d\d\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d|\s*[일.]?\s*(?:\([월화수목금토일](?:요일)?\))?\s*(?:이내|이전|이후|까지|부터|~|중순|(?:경|중)(?![가-힣])))\s*[일.]?\s*(?:\([월화수목금토일](?:요일)?\))?[\s\].,/|:·-]*/;
export function announceText(ann: string, result: string): string {
  if (!result && ann.startsWith("미정 ")) return ann.slice(3); // 발표 칸에 "미정"으로 보임
  const m = ANN_DATE.exec(ann);
  return m && result && Number(m[1]) === Number(result.slice(5, 7)) && Number(m[2]) === Number(result.slice(8, 10)) ? ann.slice(m[0].length) : ann;
}

// 설정 suto/order(봇이 처리할 순서의 ext_key 배열)에서 후보의 순번. 순서 규칙은 자동화에만 둔다(docs/suto-contract.md)
export function withBotOrder(rows: LedgerRow[], order: unknown): LedgerRow[] {
  if (!Array.isArray(order)) return rows;
  const ranks = new Map(order.map((id, i) => [String(id), i + 1]));
  return rows.map((r) => (r.status === "후보" ? { ...r, order: ranks.get(r.wrId) ?? null } : r));
}

// 오너 판정(당첨·낙첨·미정)은 응모한 건에만 — 미정은 봇 판정으로 되돌림
export const VERDICTS = ["당첨", "낙첨", "미정"] as const;
export const canJudge = (r: LedgerRow): boolean => DONE.includes(r.status);

// ledger.html:346 제목 링크. 슈투에서 모은 건은 슈투 글(원래 주소는 일부 행에만 있어 글 번호로 만든다), 그 밖은 원래 주소. 열 주소가 없으면 ""
export const titleUrl = (r: LedgerRow): string =>
  r.src === SUTO_SRC ? `https://www.suto.co.kr/cpevent/${encodeURIComponent(r.wrId)}` : /^https?:\/\//.test(r.link) ? r.link : "";

// ledger.html:214 봇 규칙으로 버린 마감 전 건 — 오너가 다시 볼 대상
export const isRedo = (r: LedgerRow, today: string): boolean =>
  r.status === "버림" && (!r.end || r.end >= today) && !/오너/.test(r.what);

// ledger.html:262-272 오너 할 일의 종류: 봇이 남긴 사유(what)로, 위에서부터 먼저 맞는 것
export const TODO_CATS: [string, RegExp][] = [
  ["앱 설치", /앱/],
  ["보안문자·문자 인증", /캡차|보안문자|인증번호|OTP/],
  ["사이트 로그인", /로그인/],
  ["인스타 응모 실패", /apply/],
  ["AI 응모 금지", /AI 에이전트|매크로|자동응모|AI 댓글/],
  ["기타", /(?:)/],
];
// 버림 보기의 사유 칩. "버림(회원가입 필요(…))"에서 안쪽 괄호 앞의 주된 사유로, 위에서부터 먼저 맞는 것
export const DROP_CATS: [string, RegExp][] = [
  ["중복", /같은 이벤트|이미 응모/],
  ["종료·참여 불가", /종료|마감|끝남|닫힘|삭제|비공개|선정 완료|상세를|원문|응모 실패|게시 오류/],
  ["앱 설치", /앱/],
  ["참여 자격", /자격|대상|거주지|재학생|만 참여 가능/],
  ["경품 총액 미달", /총액/],
  ["굿즈·뷰티", /^경품|^뷰티/],
  ["회원가입·본인확인", /회원|가입|본인 ?확인|본인 ?인증/],
  ["구매·방문·촬영", /구매|영수증|방문|현장|매장|인증샷|사진|촬영|영상/],
  ["기타", /(?:)/],
];
const dropReason = (what: string): string => what.replace(/^버림\(/, "").split("(")[0];
export const catOf = (r: LedgerRow): string =>
  r.status === "보류" ? "보류"
    : r.status === "버림" ? DROP_CATS.find(([, re]) => re.test(dropReason(r.what)))![0]
      : TODO_CATS.find(([, re]) => re.test(r.what))![0];

// 종류별 묶음(종류 순서 → 보류 마지막) — 오너 할 일 보기의 종류 칩·일괄 결정. rows 는 그 보기로 받은 행(마감 전 넘김·보류)
export function todoGroups(rows: LedgerRow[]): [string, LedgerRow[]][] {
  const g = new Map<string, LedgerRow[]>();
  for (const r of rows) g.set(catOf(r), [...(g.get(catOf(r)) ?? []), r]);
  return [...TODO_CATS.map(([k]) => k), "보류"].filter((k) => g.has(k)).map((k) => [k, g.get(k)!]);
}

// 당첨 대기 보기의 구분 칩. 수단이 둘("개별 · 문자, DM")이면 문자와 DM 양쪽에 든다
export const HOW_CATS = ["개별 문자", "개별 DM", "개별 그 밖", "공개", "모름"];
export function howCats(r: LedgerRow): string[] {
  const [kind, ways = ""] = r.how.split(" · ");
  if (kind !== "개별") return [kind];
  const cats = ways.split(", ").map((w) => `개별 ${w}`).filter((c) => HOW_CATS.includes(c));
  return cats.length ? cats : ["개별 그 밖"];
}

export function dday(date: string, today: string): string {
  const n = date ? daysBetween(today, date) : null;
  return n === null || n < 0 ? "" : n === 0 ? "오늘" : `D-${n}`;
}

const atDay = (r: LedgerRow) => r.at.slice(0, 10);
// 장부 상태 "확인 필요"는 봇 판정(data.win.state)으로 나눠 보인다(오너 2026-12-19, docs/suto-contract.md):
// 당첨 확인 요청 = 봇이 당첨 안내를 찾음(확정은 오너) · 의심 · 그 밖(확인 필요 = 발표를 못 찾음) = 미발표
export const askKind = (r: LedgerRow): string =>
  r.winState === "당첨 확인 요청" ? "당첨 확인" : r.winState === "의심" ? "의심" : "미발표";
// 미발표 행(확인 필요 중 미발표, 봇 판정이 없는 응모완료): 발표일(없으면 추정일)이 오늘(KST)보다 며칠 지났나. 지나지 않았으면 null.
// 응모완료는 이 값이 있는 행이 서버의 미발표 보기(SutoViews.kt)와 같다
export function overdue(r: LedgerRow, today: string): number | null {
  const unseen = r.status === "확인 필요" ? askKind(r) === "미발표" : r.status === "응모완료" && !r.winState;
  if (!unseen || !r.ann) return null;
  const n = daysBetween(r.ann, today);
  return n !== null && n > 0 ? n : null;
}

export type LedgerSortKey = "order" | "title" | "value" | "status" | "at" | "end" | "result" | "ann";

// 보기를 고를 때의 정렬. 없으면 응모일 최신순
export const LEDGER_VIEW_SORTS: Record<string, [LedgerSortKey, 1 | -1]> = {
  todo: ["end", 1], // 마감 가까운 순
  wait: ["ann", 1], // 발표일(없으면 추정일) 빠른 순
  unseen: ["ann", 1], // 오래된 것(발표일이 이른 것) 먼저
  cand: ["order", 1], // 봇이 응모하는 순서
};
export const LEDGER_SORT: [LedgerSortKey, 1 | -1] = ["at", -1];

export interface LedgerFilter {
  statuses: string[]; // 상태 칩(서버 조회). 비면 보기로 조회
  cat: string; // 오너 할 일 종류나 버림 사유를 누르면 그것만(ledger.html:314)
  how: string; // 당첨 대기 구분(HOW_CATS)을 누르면 그것만
  platform: string; // 플랫폼 하나 또는 NOT_INSTA
  src: string; // 수집한 곳 하나
  when: string;
  q: string; // 서버 검색(상태·기간 상관없이 전체에서)
  sortKey: LedgerSortKey;
  sortDir: 1 | -1;
}

// 서버 기본 보기가 오너 할 일이라 처음 정렬도 그 보기의 것
export const LEDGER_DEFAULT: LedgerFilter = {
  statuses: [], cat: "", how: "", platform: "", src: "", when: "", q: "", sortKey: LEDGER_VIEW_SORTS.todo[0], sortDir: LEDGER_VIEW_SORTS.todo[1],
};

// ledger.html:313-331. 검색 결과는 다른 조건 없이 그대로(상태·기간에 가려 "없음"이 되지 않게).
// 상태 없는 행(웹에서 넣은 것)은 표 아래 카드로 따로 보이니 표에 넣지 않는다
function pass(r: LedgerRow, f: LedgerFilter, t: string): boolean {
  if (!LEDGER_STATUSES.includes(r.status)) return false;
  if (f.q.trim()) return true;
  if (f.cat && catOf(r) !== f.cat) return false;
  if (f.how && !howCats(r).includes(f.how)) return false;
  if (f.platform === NOT_INSTA ? r.platform === INSTA : f.platform && r.platform !== f.platform) return false;
  if (f.src && r.src !== f.src) return false;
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
  return true;
}

// 실제로 쓰는 정렬: 봇 순서를 아는 행이 없으면(설정 없음) 가치 큰 순
export const ledgerSortOf = (rows: LedgerRow[], f: LedgerFilter): [LedgerSortKey, 1 | -1] =>
  f.sortKey === "order" && !rows.some((r) => r.order !== null) ? ["value", -1] : [f.sortKey, f.sortDir];

// ledger.html:338-341 정렬: 빈 값은 방향과 상관없이 뒤로, 같으면 나중에 들어온 것 먼저
export function ledgerView(rows: LedgerRow[], f: LedgerFilter, today: string): LedgerRow[] {
  const [sortKey, sortDir] = ledgerSortOf(rows, f);
  const val = (r: LedgerRow): string | number => r[sortKey] ?? "";
  return rows.filter((r) => pass(r, f, today)).sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x === y) return b.item.id - a.item.id;
    if (x === "") return 1;
    if (y === "") return -1;
    return (x > y ? 1 : -1) * sortDir;
  });
}

// ledger.html:368-371 결정 버튼이 붙는 행과 버튼. null 이면 버튼 없음.
export function decisionsFor(r: LedgerRow, today: string): [Decision, string][] | null {
  const decided = !!r.item.mark?.status;
  if (r.status === "후보") return CAND_DECISIONS;
  if (r.status === "버림") return isRedo(r, today) || decided ? REDO_DECISIONS : null;
  if (r.status === "넘김" || r.status === "보류") return DECISIONS;
  if (r.status === "폰 대기") return DECISIONS.slice(0, 2); // 서브폰을 켜면 봇이 알아서 이어서 하니 "봇이 해 줘"는 없음
  return null;
}

// 설정 스위치(ledger.html:395-454). 페이지는 suto/req({키: {v, at}})만 쓰고, 자동화가 반영한 뒤
// suto/now(현재값 + applied{키: 반영한 요청 at} + ig_next epoch초 + ig_open)를 쓴다. 스위치 켜짐 = 값이 false
export type LedgerReq = Record<string, { v: unknown; at: string }>;
export type LedgerNow = Record<string, unknown> & { applied?: Record<string, string> };
export const LEDGER_SWITCHES: [key: string, label: string, tip: string][] = [
  ["tag_off", "친구 태그", "끄면: 친구 태그가 필수인 이벤트는 봇이 응모하지 않고 '오너 할 일'(디스코드 카드 + 슈투 임시저장)로 넘겨요. 주최 계정 태그나 태그가 필요 없는 이벤트는 그대로 응모해요. 켜면 다시 지인 1명을 태그해 응모해요. 디스코드에 '태그 꺼'/'태그 켜'라고 써도 돼요."],
  ["ig_paused", "인스타 응모", ""],
  ["phone_off", "서브폰", "끄면: 문자 인증·카톡·인스타 앱이 필요한 응모는 '폰 대기'로 두고 문자·카톡 확인도 쉬어요. 켜면 폰 대기 건을 이어서 응모해요. 폰 연결이 끊기면 저절로 꺼지고, 다시 꽂아도 직접 켜야 해요."],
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
