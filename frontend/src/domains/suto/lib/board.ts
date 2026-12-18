import type { SutoBoardId, SutoItem } from "../types";

// 보드마다 오너 상태값이 다르다(백엔드 SutoOwnerService.STATUSES 와 같게). 청약 달력은 메모만.
export const BOARD_STATUSES: Record<SutoBoardId, string[]> = {
  housing: [],
  line2: ["가볼래", "다녀옴", "패스"],
  date: ["관심", "봇 신청", "신청함", "확정", "다녀옴", "패스"],
  travel: ["관심", "예약함", "패스"],
  suto: ["did", "skip", "bot"],
};

export function statusesOf(board: string): string[] {
  return BOARD_STATUSES[board as SutoBoardId] ?? [];
}

export interface TravelProduct {
  key: string;
  title: string;
  url: string | null;
  data: Record<string, unknown>;
  deps: SutoItem[];
  min: number;
}

// 여행 ext_key = "상품키|출발일". 백엔드가 이미 상품당 출발을 골라 주므로 묶기만 하고, 가장 싼 상품부터.
export function groupTravel(items: SutoItem[]): TravelProduct[] {
  const byKey = new Map<string, SutoItem[]>();
  for (const item of items) {
    const key = item.ext_key.slice(0, Math.max(0, item.ext_key.lastIndexOf("|"))) || item.ext_key;
    byKey.set(key, [...(byKey.get(key) ?? []), item]);
  }
  return [...byKey.entries()]
    .map(([key, deps]) => ({
      key,
      title: deps[0].title,
      url: deps[0].url,
      data: deps[0].data,
      deps,
      min: Math.min(...deps.map((d) => priceOf(d) ?? Number.POSITIVE_INFINITY)),
    }))
    .sort((a, b) => a.min - b.min || a.key.localeCompare(b.key));
}

export function priceOf(item: SutoItem): number | null {
  const price = item.data.price1;
  return typeof price === "number" ? price : null;
}

export function formatWon(value: number | null): string {
  return value === null ? "" : `${value.toLocaleString("ko-KR")}원`;
}

// "2027-01-09" → "1/9(토)". 날짜 문자열은 달력 날짜라 UTC 로 읽어 요일이 밀리지 않게 한다.
export function formatDay(date: string | null): string {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"일월화수목금토"[d.getUTCDay()]})`;
}

export function formatPeriod(start: string | null, end: string | null): string {
  if (start && end && start !== end) return `${formatDay(start)} ~ ${formatDay(end)}`;
  return formatDay(start ?? end);
}

// data 의 값 표시용: 객체·배열은 JSON 으로, 나머지는 문자열로.
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// 오늘부터 4개월(여행 수집 범위)의 "YYYY-MM" 목록. 월 필터 칩에 쓴다.
export function nextMonths(today: Date, count = 5): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth() + i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}
