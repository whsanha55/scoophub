import type { SutoItem } from "../types";
import { addDays, daysBetween, formatDay, markOf, num, str, strList, type StubInfo } from "./board";

// 데이트 달력 — 아티팩트 date-board.html 을 옮김. 컬럼 매핑은 suto-event boards/date.json
// (cat→category, region→area, visitStart→start_date). applyEnd·visitEnd 는 data 에 그대로 있다.

export const DATE_CATS = ["전체", "공공·무료", "시사회·GV", "체험단", "배송형", "할인", "공모전"];
export const DATE_REGIONS = ["전체 지역", "서울", "수도권", "주말 드라이브", "전국", "어디서나"];
export const DATE_THEMES = ["전체 테마", "먹을거", "볼거리", "공연·전시", "체험·레저", "숙박·여행"];
export const DATE_STATUSES = ["관심", "봇 신청", "신청함", "확정", "다녀옴", "패스"];
export const DATE_SORTS: [string, string][] = [["d", "마감순"], ["v", "혜택 큰 순"], ["m", "가까운 순"]];
export const DATE_COSTS: [string, string][] = [["", "상관없음"], ["0", "무료"], ["30000", "3만원 이하"], ["100000", "10만원 이하"]];
export const DATE_MINS: [string, string][] = [["", "상관없음"], ["60", "1시간 이내"], ["120", "2시간 이내"], ["180", "3시간 이내"]];

export interface DateRow {
  item: SutoItem;
  title: string;
  cat: string;
  region: string;
  themes: string[];
  benefit: string;
  how: string;
  src: string;
  site: string;
  place: string;
  mapq: string;
  trip: string;
  applyEnd: string;
  applyTime: string;
  visit: string;
  visitStart: string;
  visitEnd: string;
  when: string;
  duty: string;
  comp: string;
  cost: number | null;
  value: number | null;
  mins: number | null;
  found: string;
  rush: string;
  cal: string; // 오너 조회에만 있다(공개 뷰가 뺌)
  review: boolean;
  walkin: boolean;
  free: boolean;
  unverified: boolean;
}

export function toDateRow(item: SutoItem): DateRow {
  const d = item.data;
  return {
    item,
    title: item.title,
    cat: item.category ?? "",
    region: item.area || "서울", // date-board.html:155
    themes: strList(d.themes),
    benefit: str(d.benefit),
    how: str(d.how),
    src: str(d.src),
    site: str(d.site),
    place: str(d.place),
    mapq: str(d.mapq),
    trip: str(d.trip),
    applyEnd: str(d.applyEnd),
    applyTime: str(d.applyTime),
    visit: str(d.visit),
    visitStart: item.start_date ?? "",
    visitEnd: str(d.visitEnd),
    when: str(d.when),
    duty: str(d.duty),
    comp: str(d.comp),
    cost: num(d.cost),
    value: num(d.value),
    mins: num(d.mins),
    found: str(d.found),
    rush: str(d.rush),
    cal: str(d.cal),
    review: d.review === true,
    walkin: d.walkin === true,
    free: d.free === true,
    unverified: d.verified === false,
  };
}

// date-board.html:156 이동 분(모르면 서울 30분, 어디서나 0분)
export const minsOf = (r: DateRow): number => r.mins ?? (r.region === "서울" ? 30 : r.region === "어디서나" ? 0 : 999);

// date-board.html:159 지난 것: 패스, 방문 끝 지남, 신청 마감 지났는데 신청·확정·다녀옴이 아님
export function dateGone(r: DateRow, today: string): boolean {
  const st = markOf(r.item);
  if (st === "패스") return true;
  if (r.visitEnd && r.visitEnd < today) return true;
  return !!r.applyEnd && r.applyEnd < today && !["신청함", "확정", "다녀옴"].includes(st);
}

// date-board.html:160 마감순 키: 남은 신청 마감 → 아직 안 열린 방문 시작 → 방문 끝
export function dateSortKey(r: DateRow, today: string): string {
  if (r.applyEnd && r.applyEnd >= today) return r.applyEnd;
  if (r.visitStart && r.visitStart > today) return r.visitStart;
  return r.visitEnd || "2099-01-01";
}

// date-board.html:166-175
export function dateStub(r: DateRow, today: string): StubInfo {
  const dn = (to: string) => {
    const n = daysBetween(today, to) ?? 0;
    return n === 0 ? "D-day" : `D-${n}`;
  };
  const a = r.applyEnd;
  const s = r.visitStart;
  const e = r.visitEnd;
  if (a && a >= today) {
    return { big: dn(a), small: "신청 마감", sub: formatDay(a) + (r.applyTime ? ` ${r.applyTime}` : ""), hot: (daysBetween(today, a) ?? 99) <= 3 };
  }
  if (a && !s && !e) return { big: "마감", small: "신청 끝남", sub: formatDay(a) };
  if (s && s > today) return { big: dn(s), small: "시작", sub: formatDay(s) };
  if (e && e >= today) return { big: "진행 중", small: "끝", sub: formatDay(e) };
  if (e) return { big: "끝", small: "종료", sub: formatDay(e) };
  return { big: "상시" };
}

export interface DateFilter {
  cat: string;
  region: string;
  theme: string;
  cost: string;
  mins: string;
  sort: string;
  status: string;
  rush: boolean;
  noReview: boolean;
  walkin: boolean;
  hideGone: boolean;
  q: string;
}

export const DATE_DEFAULT: DateFilter = {
  cat: "전체", region: "전체 지역", theme: "전체 테마", cost: "", mins: "", sort: "d", status: "전체",
  rush: false, noReview: false, walkin: false, hideGone: true, q: "",
};

// date-board.html:215-217
export function dateView(rows: DateRow[], f: DateFilter, today: string): DateRow[] {
  const q = f.q.trim().toLowerCase();
  const v = rows.filter((r) => {
    const st = markOf(r.item);
    return (f.cat === "전체" || r.cat === f.cat)
      && (f.region === "전체 지역" || r.region === f.region)
      && (f.theme === "전체 테마" || r.themes.includes(f.theme))
      && (f.cost === "" || (r.cost !== null && r.cost <= Number(f.cost)))
      && (f.mins === "" || minsOf(r) <= Number(f.mins))
      && (!f.noReview || !r.review)
      && (!f.walkin || r.walkin)
      && (!f.rush || !!r.rush)
      && (f.status === "전체" || (f.status === "표시 안 함" ? !st : st === f.status))
      && (!f.hideGone || f.status === "패스" || !dateGone(r, today))
      && (!q || [r.title, r.place, r.trip, r.src, r.region, r.how, r.when, r.duty, r.benefit, r.site, r.item.mark?.memo ?? ""]
        .join(" ").toLowerCase().includes(q));
  });
  const key = (r: DateRow) => dateSortKey(r, today);
  const byKey = (a: DateRow, b: DateRow) => key(a).localeCompare(key(b));
  const sorts: Record<string, (a: DateRow, b: DateRow) => number> = {
    d: byKey,
    v: (a, b) => (b.value ?? 0) - (a.value ?? 0) || byKey(a, b),
    m: (a, b) => minsOf(a) - minsOf(b) || byKey(a, b),
  };
  return v.sort(sorts[f.sort] ?? byKey);
}

// date-board.html:210 7일 안 신청 마감(오늘 포함 7일)
export const applyEndsWithinWeek = (r: DateRow, today: string): boolean =>
  !!r.applyEnd && r.applyEnd >= today && r.applyEnd <= addDays(today, 6) && markOf(r.item) !== "패스";

export const wonText = (n: number): string => (n === 0 ? "무료" : `약 ${n.toLocaleString("ko-KR")}원`);

// 내 가능 일정(date/avail, 오너 설정). week 는 월~일, "" = 안 됨, "00:00" = 종일. exc 는 그날만 다른 값.
// 없으면 평일 19시 이후·주말 종일 — 봇 신청 기본값과 같아야 한다(date-board.html:145-146,161)
export interface Avail {
  week: string[];
  exc: Record<string, string>;
}
export const AVAIL_DEFAULT: Avail = { week: ["19:00", "19:00", "19:00", "19:00", "19:00", "00:00", "00:00"], exc: {} };
export const AVAIL_OPTIONS: [string, string][] = [
  ["", "안 됨"], ["00:00", "종일"], ["10:00", "10시 이후"], ["12:00", "12시 이후"], ["14:00", "14시 이후"],
  ["16:00", "16시 이후"], ["18:00", "18시 이후"], ["19:00", "19시 이후"], ["20:00", "20시 이후"],
];
export const WEEKDAYS = "월화수목금토일";
const DAY_KEY = /^\d{4}-\d\d-\d\d$/;

// date-board.html:260 모양이 다르면 기본값
export function availOf(v: unknown): Avail {
  const x = v && typeof v === "object" ? (v as { week?: unknown; exc?: unknown }) : {};
  if (!Array.isArray(x.week) || x.week.length !== 7) return AVAIL_DEFAULT;
  const exc = x.exc && typeof x.exc === "object" && !Array.isArray(x.exc) ? x.exc : {};
  return { week: x.week.map(String), exc: Object.fromEntries(Object.entries(exc).map(([k, t]) => [k, String(t)])) };
}

// 저장 값: 지난(또는 날짜가 아닌) 예외는 지운다(date-board.html:229)
export const availToSave = (a: Avail, today: string): Avail => ({
  week: a.week,
  exc: Object.fromEntries(Object.entries(a.exc).filter(([k]) => DAY_KEY.test(k) && k >= today)),
});

export const availLabel = (t: string): string => AVAIL_OPTIONS.find(([v]) => v === t)?.[1] ?? `${t} 이후`;

// date-board.html:225 "월 19시~ · … · 토 종일 · 예외 2일"
export function availSummary(a: Avail, today: string): string {
  const exc = Object.keys(availToSave(a, today).exc).length;
  return a.week.map((t, i) => `${WEEKDAYS[i]} ${t === "" ? "✕" : t === "00:00" ? "종일" : `${t.slice(0, 2)}시~`}`).join(" · ")
    + (exc ? ` · 예외 ${exc}일` : "");
}
