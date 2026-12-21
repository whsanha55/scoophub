import type { SutoItem } from "../types";
import { addDays, daysBetween, formatDay, markOf, str } from "./board";

// 2호선 나들이 — 아티팩트 line2-board.html 을 옮김. 컬럼 매핑은 suto-event boards/line2.json
// (id→ext_key, kind→category, area→area, start→start_date, end→end_date).

// line2-board.html:117 역(공원은 park)
export const LINE2_AREAS: [string, boolean][] = [
  ["강남", false], ["역삼", false], ["선릉", false], ["삼성", false], ["종합운동장", false], ["잠실새내", false],
  ["잠실", false], ["석촌호수", true], ["올림픽공원", true], ["잠실나루", false], ["강변", false], ["구의", false],
  ["건대입구", false], ["성수", false], ["서울숲", true], ["뚝섬", false], ["한양대", false], ["왕십리", false],
];
export type Line2Tab = "all" | "tonight" | "weekend" | "leave";
export const LINE2_TABS: [Line2Tab, string][] = [["all", "전체"], ["tonight", "오늘 저녁"], ["weekend", "이번 주말"], ["leave", "연차각"]];
export const LINE2_KINDS = ["전체", "팝업", "먹거리", "새 가게", "전시", "공연", "축제·시즌", "마켓", "기타"];
export const LINE2_LEVELS = ["상", "상·중", "전체"];
export const LINE2_STATUSES = ["가볼래", "다녀옴", "패스"];
export const LINE2_SORTS: [string, string][] = [["g", "상 먼저"], ["e", "끝나는 순"], ["n", "새로 들어온 순"], ["a", "역 순서"]];

export interface Line2Row {
  item: SutoItem;
  title: string;
  area: string;
  kind: string;
  start: string;
  end: string;
  place: string;
  hours: string;
  price: string;
  resv: string;
  leave: string;
  sum: string;
  pick: string;
  site: string;
  first: string;
  lv: string;
  wkEve: boolean;
  wkend: boolean;
  free: boolean;
}

export function toLine2Row(item: SutoItem): Line2Row {
  const d = item.data;
  return {
    item,
    title: item.title,
    area: item.area ?? "",
    kind: item.category ?? "",
    start: item.start_date ?? "",
    end: item.end_date ?? "",
    place: str(d.place),
    hours: str(d.hours),
    price: str(d.price),
    resv: str(d.resv),
    leave: str(d.leave),
    sum: str(d.sum),
    pick: str(d.pick),
    site: str(d.site),
    first: str(d.first),
    lv: str(d.lv) || "중", // 아직 안 매긴 것은 중으로(line2-board.html:139)
    wkEve: d.wkEve === true,
    wkend: d.wkend === true,
    free: d.free === true,
  };
}

// line2-board.html:132-145
const onDay = (r: Line2Row, k: string) => (!r.start || r.start <= k) && (!r.end || k <= r.end);

export function line2Tabs(today: string): Record<Line2Tab, (r: Line2Row) => boolean> {
  const dow = new Date(`${today}T00:00:00`).getDay();
  const weekday = dow % 6 !== 0;
  // 일요일이면 이번 주말은 어제(토)와 오늘. 아티팩트는 다음 토요일 하루만 봐서 고쳤다.
  const sat = addDays(today, dow === 0 ? -1 : 6 - dow);
  const sun = addDays(sat, 1);
  return {
    all: () => true,
    tonight: (r) => onDay(r, today) && (weekday ? r.wkEve : r.wkend),
    weekend: (r) => r.wkend && (onDay(r, sat) || onDay(r, sun)),
    leave: (r) => !!r.leave,
  };
}

export const line2Ended = (r: Line2Row, today: string): boolean => !!r.end && r.end < today;
export const line2Hidden = (r: Line2Row, today: string): boolean => markOf(r.item) === "패스" || line2Ended(r, today);
export const inLevel = (r: Line2Row, level: string): boolean => level === "전체" || level.includes(r.lv);
const areaIndex = (a: string) => {
  const i = LINE2_AREAS.findIndex(([x]) => x === a);
  return i < 0 ? 99 : i;
};

export interface Line2Filter {
  level: string;
  area: string;
  tab: Line2Tab;
  kind: string;
  sort: string;
  status: string;
  free: boolean;
  hidePass: boolean;
  unseen: boolean; // 안 본 것만(오너)
  q: string;
}

export const LINE2_DEFAULT: Line2Filter = {
  level: "상·중", area: "", tab: "all", kind: "전체", sort: "g", status: "전체", free: false, hidePass: true, unseen: false, q: "",
};

// line2-board.html:177-183. 내가 표시한 것을 볼 때는 등급·안 본 것만으로 숨기지 않는다. upto 는 오너의 seen_upto
export function line2View(rows: Line2Row[], f: Line2Filter, today: string, upto = ""): Line2Row[] {
  const tabs = line2Tabs(today);
  const mine = LINE2_STATUSES.includes(f.status);
  const q = f.q.trim().toLowerCase();
  const v = rows.filter((r) => {
    const st = markOf(r.item);
    return (mine || (inLevel(r, f.level) && (!f.unseen || line2New(r, upto))))
      && (!f.area || r.area === f.area)
      && tabs[f.tab](r)
      && (f.kind === "전체" || r.kind === f.kind)
      && (!f.free || r.free)
      && (f.status === "전체" || (f.status === "표시 안 함" ? !st : st === f.status))
      && (!f.hidePass || f.status === "패스" || !line2Hidden(r, today))
      && (!q || [r.title, r.sum, r.place, r.area, r.kind, r.pick, r.site, r.price, r.item.mark?.memo ?? ""].join(" ").toLowerCase().includes(q));
  });
  const ek = (r: Line2Row) => r.end || "9999";
  const byEnd = (a: Line2Row, b: Line2Row) => ek(a).localeCompare(ek(b));
  const sorts: Record<string, (a: Line2Row, b: Line2Row) => number> = {
    g: (a, b) => "상중하".indexOf(a.lv) - "상중하".indexOf(b.lv) || byEnd(a, b),
    e: byEnd,
    n: (a, b) => b.first.localeCompare(a.first) || byEnd(a, b),
    a: (a, b) => areaIndex(a.area) - areaIndex(b.area) || byEnd(a, b),
  };
  return v.sort(sorts[f.sort] ?? byEnd);
}

// line2-board.html:150 기간 글
export function line2Period(r: Line2Row, today: string): string {
  const left = r.end ? daysBetween(today, r.end) : null;
  if (r.start && r.start > today) return `${formatDay(r.start)} 시작${r.end ? ` ~ ${formatDay(r.end)}` : ""}`;
  if (r.end && left !== null) return `~ ${formatDay(r.end)}${left <= 7 ? ` (${left ? `${left}일 남음` : "오늘 끝"})` : ""}`;
  return "상시";
}

export const line2DaysLeft = (r: Line2Row, today: string): number | null => (r.end ? daysBetween(today, r.end) : null);

// 봤음·신규(line2-board.html:141-144). upto = line2/seen_upto(오너 설정, data.first 와 문자열 비교).
// 봤음 = "여기까지 봤어요"를 누를 때까지 들어온 것. 신규(안 본 것) = 그 뒤에 들어왔고 아직 표시 안 한 것
export const line2Seen = (r: Line2Row, upto: string): boolean => !!upto && r.first <= upto;
export const line2New = (r: Line2Row, upto: string): boolean => !markOf(r.item) && r.first > upto;

// line2-board.html:211 지금 시각이 아니라 이 화면에 실린 가장 늦은 first 까지 — 열어 둔 사이 들어온 것은 안 본 것으로 남음
export const seenUptoAfter = (rows: Line2Row[], upto: string): string =>
  rows.reduce((m, r) => (r.first > m ? r.first : m), upto);

export const seenUptoOf = (v: unknown): string => (typeof v === "string" ? v : "");
