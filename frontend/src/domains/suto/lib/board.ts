import type { Tone } from "@/lib/tone";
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

// 상태 이름(DB 값 그대로) → 태그 색. 같은 이름은 어느 보드에서나 같은 색, 표에 없으면 회색(분류·지역 등).
// 장부 상태(LEDGER_STATUSES)·확인 필요의 갈래(askKind)·표시(BOARD_STATUSES)·청약 날짜 칸, 그리고 뜻 있는 분류(무료)
export const TONE: Record<string, Tone> = {
  관심: "purple", 가볼래: "purple",
  후보: "blue", 응모완료: "blue", "봇 신청": "blue", 신청함: "blue", 예약함: "blue", "접수 예정": "blue",
  당첨: "green", 확정: "green", 다녀옴: "green", 무료: "green", "공공·무료": "green",
  "오너 할 일": "orange", 넘김: "orange", 보류: "orange", "폰 대기": "blue", "확인 필요": "orange", "당첨 확인": "orange", 의심: "orange", 미발표: "orange", "오늘 접수": "orange",
  낙첨: "pink",
  "당첨 대기": "blue", 개별: "purple", 공개: "blue", 모름: "gray",
  패스: "gray", 버림: "gray", "확인 불가": "gray", "지난 것": "gray",
};
export const toneOf = (s: string): Tone => TONE[s] ?? "gray";

// 요약 타일(서버 stats 의 label) → 바탕색. 모르는 라벨은 회색
const STAT_TONE: Record<string, Tone> = {
  "응모 오늘": "blue", "7일": "blue", 전체: "gray",
  "7일 안 신청 마감": "orange", "무료 행사": "green", "관심·신청": "purple",
  "오늘 저녁 가능": "green", "7일 안 종료": "orange", 가볼래: "purple",
  상품: "blue", 출발일: "blue", "최저 1인": "green",
  "수도권 무순위 접수 예정": "blue", "일반분양 알림 대상": "purple", "공공 알림 대상": "purple",
};
export const statToneOf = (label: string): Tone => STAT_TONE[label] ?? "gray";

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
// 자동화가 쓴 글을 줄(줄바꿈·문장 끝·" — "·단계 ①②·괄호와 따옴표 밖의 " + ")로 나누고, 줄 안의 주소를 링크 조각으로 뗀다. 주소는 ASCII 만(뒤에 붙은 조사·괄호·쉼표 제외), 한글은 @ 뒤 계정 이름만.
const URL_RE = /(https?:\/\/(?:@[\w가-힣.-]+|[!#-&*+\-./0-9:;=?A-Z_a-z~])+)/;
export function textLines(s: string): { text: string; href?: string }[][] {
  return s.split(/\n| — | \. | (?=[①-⑳])| \+ (?![^(]*\))(?=[^"]*(?:"[^"]*"[^"]*)*$)|(?<=[가-힣)"”]\.) /).filter((l) => l.trim()).map((line) =>
    line.split(URL_RE).flatMap((part, i) => {
      if (i % 2 === 0) return part ? [{ text: part }] : [];
      const href = part.replace(/[.:;?!]+$/, "");
      const label = href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
      const link = { text: label.length > 36 ? `${label.slice(0, 35)}…` : label, href };
      return href === part ? [link] : [link, { text: part.slice(href.length) }];
    }));
}
// 넘김 글의 줄머리("할 일: …")를 라벨로 뗀다(형식은 suto-event suto-apply "넘김 글"). 줄머리가 없는 줄은 fallback 라벨
export function noteRows(s: string, fallback: string): { label: string; text: string }[] {
  return s.split("\n").filter((l) => l.trim()).map((line) => {
    const m = /^(할 일|주의|한 일|이유): (.+)$/.exec(line);
    return m ? { label: m[1], text: m[2] } : { label: fallback, text: line };
  });
}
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
