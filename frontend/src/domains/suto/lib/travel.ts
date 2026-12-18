import type { SutoItem } from "../types";
import { markOf, num, str } from "./board";

// 여행 특가 — 아티팩트 travel-board.html 을 옮김. 컬럼 매핑은 suto-event boards/travel.json
// (kind→category, dest→area, dep→start_date). 상품당 출발 고르기(5위까지, 같은 가격 모두)·기준가 상한·월은 서버가 한다.

export const TRAVEL_KINDS: [string, string][] = [["", "전체"], ["에어텔", "에어텔·자유여행"], ["항공권", "항공권"]];
export const TRAVEL_LEAVES: [string, string][] = [["", "전체"], ["0", "0일"], ["1", "1일"], ["2", "2일"], ["3", "3일"]];
export const TRAVEL_SORTS: [string, string][] = [["pr", "가격순"], ["dc", "기준가 대비 할인순"], ["dt", "가까운 출발순"]];
export const TRAVEL_STATUS_FILTERS: [string, string][] = [["hide", "패스 숨김"], ["", "전체"], ["관심", "관심"], ["예약함", "예약함"], ["패스", "패스"]];

export interface TravelDep {
  item: SutoItem;
  dep: string;
  ret: string;
  days: number;
  leave: number | null;
  price1: number;
  seats: number | null;
}

export interface TravelProduct {
  key: string;
  title: string;
  url: string | null;
  nation: string;
  dest: string;
  kind: string;
  src: string;
  agency: string;
  from: string;
  deps: TravelDep[];
}

export interface TravelBase {
  flight: number;
  room: number;
}

// 여행 ext_key = "상품키|출발일". 1인가·출발일이 있는 항목만 상품으로 묶는다(직접 넣은 가격 없는 항목은 따로 보인다).
export function groupTravel(items: SutoItem[]): TravelProduct[] {
  const byKey = new Map<string, TravelProduct>();
  for (const item of items) {
    const price1 = num(item.data.price1);
    if (price1 === null || !item.start_date) continue;
    const key = item.ext_key.slice(0, Math.max(0, item.ext_key.lastIndexOf("|"))) || item.ext_key;
    const d = item.data;
    const p = byKey.get(key) ?? {
      key,
      title: item.title,
      url: item.url,
      nation: str(d.nation) || (item.area ?? ""),
      dest: item.area ?? "",
      kind: item.category ?? "",
      src: str(d.src),
      agency: str(d.agency),
      from: str(d.from),
      deps: [],
    };
    p.deps.push({ item, dep: item.start_date, ret: str(d.ret), days: num(d.days) ?? 1, leave: num(d.leave), price1, seats: num(d.seats) });
    byKey.set(key, p);
  }
  return [...byKey.values()];
}

// travel-board.html:176-178 기준가 키·1인 기준가. 에어텔은 일수까지 묶는다.
export const baseKey = (nation: string, kind: string, days: number): string => `${nation}|${kind}${kind === "에어텔" ? `|${days}일` : ""}`;
export const basePrice = (base: TravelBase, kind: string, days: number): number =>
  kind === "항공권" ? base.flight : base.flight + (base.room / 2) * Math.max(days - 1, 0);
export const discountOf = (base: TravelBase | null, p: TravelProduct, d: TravelDep): number | null => {
  const b = base ? basePrice(base, p.kind, d.days) : 0;
  return b ? Math.round((1 - d.price1 / b) * 100) : null;
};

export function baseOf(settings: Record<string, unknown>): TravelBase | null {
  const v = settings.base;
  if (!v || typeof v !== "object") return null;
  const { flight, room } = v as Record<string, unknown>;
  return typeof flight === "number" && typeof room === "number" ? { flight, room } : null;
}

export function avgOf(settings: Record<string, unknown>): Record<string, number> {
  const v = settings.avg;
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number"));
}

export interface TravelFilter {
  kind: string;
  leave: string;
  natOff: string[];
  status: string;
  sort: string;
}

export const TRAVEL_DEFAULT: TravelFilter = { kind: "", leave: "", natOff: [], status: "hide", sort: "pr" };

export interface TravelView extends TravelProduct {
  ds: TravelDep[];
  best: TravelDep;
}

// travel-board.html:218-229. 출발 조건(상태·연차)으로 거른 뒤 남은 출발이 있는 상품만, 최저가 출발을 대표로.
export function travelView(products: TravelProduct[], f: TravelFilter, base: TravelBase | null): TravelView[] {
  const depOk = (d: TravelDep) => {
    const s = markOf(d.item);
    if (f.status === "hide" ? s === "패스" : f.status && s !== f.status) return false;
    return f.leave === "" || String(d.leave) === f.leave;
  };
  const view: TravelView[] = [];
  for (const p of products) {
    if ((f.kind && p.kind !== f.kind) || f.natOff.includes(p.nation)) continue;
    const ds = p.deps.filter(depOk).sort((a, b) => a.dep.localeCompare(b.dep));
    const best = ds.reduce<TravelDep | undefined>((m, d) => (!m || d.price1 < m.price1 ? d : m), undefined);
    if (best) view.push({ ...p, ds, best });
  }
  const off = (v: TravelView) => discountOf(base, v, v.best) ?? -999;
  const sorts: Record<string, (a: TravelView, b: TravelView) => number> = {
    pr: (a, b) => a.best.price1 - b.best.price1,
    dc: (a, b) => off(b) - off(a) || a.best.price1 - b.best.price1,
    dt: (a, b) => (a.ds[0]?.dep ?? "").localeCompare(b.ds[0]?.dep ?? "") || a.best.price1 - b.best.price1,
  };
  return view.sort(sorts[f.sort] ?? sorts.pr);
}
