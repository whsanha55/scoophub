import type { SutoBoardId, SutoItem } from "../types";

// 메모 편집기에 보이는 상태 버튼(백엔드 SutoOwnerService.STATUSES 와 같은 값). 청약 달력은 메모만.
// 응모 장부의 did·skip·bot 은 대상 행에만 붙는 결정 버튼(ledger.ts)으로만 고른다.
export const BOARD_STATUSES: Record<SutoBoardId, string[]> = {
  housing: [],
  line2: ["가볼래", "다녀옴", "패스"],
  date: ["관심", "봇 신청", "신청함", "확정", "다녀옴", "패스"],
  travel: ["관심", "예약함", "패스"],
  suto: [],
};

export function statusesOf(board: string): string[] {
  return BOARD_STATUSES[board as SutoBoardId] ?? [];
}

// data 는 자동화가 쓴 JSON 이라 값마다 타입을 확인해 꺼낸다.
export const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// 왼쪽 날짜 칸(청약·데이트): 큰 글씨, 작은 글씨, 날짜, 강조
export interface StubInfo {
  big: string;
  small?: string;
  sub?: string;
  hot?: boolean;
}

export const markOf = (item: SutoItem): string => (item.mark?.status ?? "");

// 날짜는 "YYYY-MM-DD" 문자열로 비교한다(아티팩트와 같게 사용자 기기 날짜 기준).
const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

// to - from (일). 날짜가 아니면 null.
export function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 864e5);
}

// "2027-01-09" → "1/9(토)". 날짜 문자열은 달력 날짜라 UTC 로 읽어 요일이 밀리지 않게 한다.
export function formatDay(date: string | null | undefined): string {
  if (!date || !/^\d{4}-\d\d-\d\d/.test(date)) return "";
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"일월화수목금토"[d.getUTCDay()]})`;
}

export function formatPeriod(start: string | null, end: string | null): string {
  if (start && end && start !== end) return `${formatDay(start)} ~ ${formatDay(end)}`;
  return formatDay(start ?? end);
}

export const formatWon = (value: number): string => `${value.toLocaleString("ko-KR")}원`;
// 312000 → "31.2만"
export const formatMan = (value: number): string => `${(Math.round(value / 1000) / 10).toLocaleString("ko-KR")}만`;

export const isHttps = (url: string | null | undefined): url is string => /^https:\/\//.test(url ?? "");
export const naverMap = (query: string): string => `https://map.naver.com/p/search/${encodeURIComponent(query)}`;

// 칩 건수: 선택지마다 조건에 맞는 행 수
export function countBy<T>(rows: T[], options: string[], match: (row: T, option: string) => boolean): Record<string, number> {
  return Object.fromEntries(options.map((o) => [o, rows.filter((r) => match(r, o)).length]));
}

// 이번 달부터 다섯 달(여행 수집 범위)의 "YYYY-MM". 여행 월 칩(서버 필터)에 쓴다.
export function nextMonths(today: Date, count = 5): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth() + i, 1));
    out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  }
  return out;
}
