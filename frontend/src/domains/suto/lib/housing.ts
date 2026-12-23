import type { SutoItem } from "../types";
import { daysBetween, formatDay, num, str, strList, type StubInfo } from "./board";

// 청약 달력 — 아티팩트 ipo-board.html 을 옮김. 컬럼 매핑은 suto-event boards/housing.json
// (sec→category, region→area, name→title, start→start_date, end→end_date).

export type HousingTab = "apt" | "sale" | "pub";
export const HOUSING_TABS: [HousingTab, string][] = [["apt", "무순위 청약"], ["sale", "일반분양"], ["pub", "공공"]];
export const HOUSING_HEADINGS: Record<HousingTab, string> = {
  apt: "무순위·잔여세대 청약",
  sale: "일반분양·오피스텔 (수도권)",
  pub: "공공 LH·SH (수도권) · 청년안심주택 (서울)",
};
export const METRO = ["서울", "경기", "인천"];

export interface HousingPrice {
  type: string;
  price: string;
  movein: string;
}

export interface HousingRow {
  item: SutoItem;
  sec: string;
  region: string;
  type: string;
  src: string;
  builder: string;
  notice: string;
  start: string;
  end: string;
  result: string;
  contract: string;
  addr: string;
  units: string;
  wait: number | null; // 예비입주자만 뽑는 공고의 모집 인원(units 는 단지 전체 세대수)
  rent: string; // 전세금·보증금 범위(공고문에서 읽은 글)
  lines: string[]; // 공고문 요약
  prices: HousingPrice[];
  pdf: string;
  amin: number | null;
  amax: number | null;
  sp: string;
  r1: string;
  cap: boolean;
  ok: boolean; // 오너 조회에만 있다(공개 뷰가 뺌)
}

export function toHousingRow(item: SutoItem): HousingRow {
  const d = item.data;
  const prices = Array.isArray(d.prices) ? d.prices : [];
  return {
    item,
    sec: item.category ?? "",
    region: item.area ?? "",
    type: str(d.type),
    src: str(d.src),
    builder: str(d.builder),
    notice: str(d.notice),
    start: item.start_date ?? "",
    end: item.end_date ?? "",
    result: str(d.result),
    contract: str(d.contract),
    addr: str(d.addr),
    units: str(d.units),
    wait: num(d.wait),
    rent: str(d.rent),
    lines: strList(d.lines),
    prices: prices.flatMap((p) =>
      p && typeof p === "object" ? [{ type: str(p.type), price: str(p.price), movein: str(p.movein) }] : [],
    ),
    pdf: str(d.pdf),
    amin: num(d.amin),
    amax: num(d.amax),
    sp: str(d.sp),
    r1: str(d.r1),
    cap: d.cap === true,
    ok: d.ok === true,
  };
}

// ipo-board.html:118 — "44,831"(만원) → "4.48억"
export const eok = (p: string): string => (/^[\d, ]+$/.test(p) ? `${(Number(p.replace(/\D/g, "")) / 10000).toFixed(2)}억` : p);

export const rangeOf = (a: string, b: string): string => (a === b || !b ? formatDay(a) : `${formatDay(a)} ~ ${formatDay(b)}`);

// ipo-board.html:121-127 접수 날짜 칸
export function housingStub(row: HousingRow, today: string): StubInfo {
  if (row.sec !== "apt" && !row.start) return { big: "공고", small: formatDay(row.notice) };
  const a = row.start;
  const b = row.end || a;
  if (!a) return { big: "미정" };
  if (b < today) return { big: "마감", small: formatDay(row.end) };
  if (a <= today) return { big: "접수 중", small: b === today ? "오늘 마감" : `${formatDay(row.end)}까지`, hot: true };
  const n = daysBetween(today, a) ?? 0;
  return { big: `D-${n}`, small: formatDay(a), hot: n <= 1 };
}

// ipo-board.html:145 공공 유형
export const pubKind = (row: HousingRow): string =>
  /신혼/.test(row.type) ? "신혼희망" : /분양/.test(row.type) ? "공공분양" : /행복/.test(row.type) ? "행복주택" : row.type || "기타";

// ipo-board.html:135 전용면적
export function areaText(row: HousingRow): string {
  if (row.amax === null) return "";
  const r = (v: number) => String(Number(v.toFixed(1)));
  return `${row.amin === null || row.amin === row.amax ? "" : `${r(row.amin)} ~ `}${r(row.amax)}㎡`;
}

export function supplyText(row: HousingRow): string {
  const units = row.units && `${row.units}세대`;
  if (row.wait === null) return units;
  return `예비입주자 ${row.wait}명 모집${units && ` (단지 전체 ${units})`}`;
}

export interface HousingFilter {
  reg: string;
  st: string; // 무순위 접수 상태
  src: string; // 일반분양 종류
  kind: string; // 공공 유형
  cap: boolean;
  m59: boolean;
  ok: boolean;
}

// 탭마다 기본값이 다르다(ipo-board.html:108): 무순위만 지역 = 수도권
export const housingDefault = (tab: HousingTab): HousingFilter => ({
  reg: tab === "apt" ? "수도권" : "전체",
  st: "전체",
  src: "전체",
  kind: "전체",
  cap: false,
  m59: false,
  ok: false,
});

export const regionOptions = (tab: HousingTab): string[] => (tab === "apt" ? ["수도권", "서울", "전체"] : ["전체", "서울", "경기", "인천"]);

export const regionMatch = (row: HousingRow, reg: string): boolean =>
  reg === "전체" || (reg === "수도권" ? METRO.includes(row.region) : row.region === reg);

// ipo-board.html:160-163. 마감 지난 공고는 서버가 이미 뺀다(end_date < 오늘) — 아티팩트 "마감 숨김" 기본값과 같다.
export function housingPass(row: HousingRow, tab: HousingTab, f: HousingFilter, today: string): boolean {
  if (!regionMatch(row, f.reg)) return false;
  if (tab === "apt") {
    const open = !!row.start && row.start <= today;
    return f.st === "전체" || (f.st === "접수 중" ? open : !open);
  }
  if (tab === "sale") {
    return (f.src === "전체" || row.src === f.src) && (!f.cap || row.cap) && (!f.m59 || (row.amax ?? 0) >= 59) && (!f.ok || row.ok);
  }
  return (f.kind === "전체" || pubKind(row) === f.kind) && (!f.ok || row.ok);
}
