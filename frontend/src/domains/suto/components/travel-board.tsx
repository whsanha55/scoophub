"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { formatDay, formatMan, formatWon, isHttps, markOf, nextMonths } from "../lib/board";
import {
  TRAVEL_DEFAULT, TRAVEL_KINDS, TRAVEL_LEAVES, TRAVEL_SORTS, TRAVEL_STATUS_FILTERS, avgOf, baseKey, baseOf, basePrice,
  discountOf, groupTravel, travelView, type TravelBase, type TravelFilter, type TravelView,
} from "../lib/travel";
import type { SutoItem, SutoMarkInput } from "../types";
import { PlainCard, type OwnerActions } from "./item-card";
import { MarkEditor } from "./mark-editor";
import { Chips, Empty, ItemId, RowCard, SelectBox, Stats } from "./parts";

interface BoardProps {
  items: SutoItem[];
  settings: Record<string, unknown>;
  owner: boolean;
  month: string;
  onMonth: (month: string) => void;
  actions: OwnerActions;
}

// 여행 특가: 가격순, 패스 숨김이 기본(travel-board.html:146-147). 출발 월은 서버 필터.
export function TravelBoard({ items, settings, owner, month, onMonth, actions }: BoardProps) {
  const products = useMemo(() => groupTravel(items), [items]);
  const unpriced = items.filter((i) => !products.some((p) => p.deps.some((d) => d.item.id === i.id)));
  const base = baseOf(settings);
  const avg = avgOf(settings);
  const months = useMemo(() => nextMonths(new Date()), []);
  const [f, setF] = useState<TravelFilter>(TRAVEL_DEFAULT);
  const set = (patch: Partial<TravelFilter>) => setF((prev) => ({ ...prev, ...patch }));
  const view = travelView(products, f, base);
  const nations = [...new Set(products.map((p) => p.nation).filter(Boolean))].sort();

  // travel-board.html:230-231
  const deps = products.flatMap((p) => p.deps);
  const lowest = deps.reduce((m, d) => Math.min(m, d.price1), Number.POSITIVE_INFINITY);
  const tiles = [
    { label: "상품", value: products.length.toLocaleString("ko-KR") },
    { label: "출발일", value: deps.length.toLocaleString("ko-KR") },
    { label: "최저 1인", value: Number.isFinite(lowest) ? formatMan(lowest) : "–" },
  ];

  return (
    <div className="space-y-4">
      <Stats tiles={tiles} />
      <div className="space-y-2">
        <Chips
          label="출발"
          options={["", ...months].map((m) => ({ value: m, label: m ? `${Number(m.slice(5))}월` : "전체" }))}
          isOn={(v) => month === v}
          onToggle={onMonth}
        />
        <Chips label="종류" options={TRAVEL_KINDS.map(([value, label]) => ({ value, label }))} isOn={(v) => f.kind === v} onToggle={(kind) => set({ kind })} />
        <Chips
          label="연차"
          options={TRAVEL_LEAVES.map(([value, label]) => ({ value, label, count: value === "" ? deps.length : deps.filter((d) => String(d.leave) === value).length }))}
          isOn={(v) => f.leave === v}
          onToggle={(leave) => set({ leave })}
        />
        <Chips
          label="나라"
          options={[
            { value: "", label: f.natOff.length ? "전체 선택" : "전체 해제" },
            ...nations.map((n) => ({ value: n, count: products.filter((p) => p.nation === n).length })),
          ]}
          isOn={(v) => v !== "" && !f.natOff.includes(v)}
          onToggle={(v) => set({
            natOff: v === "" ? (f.natOff.length ? [] : nations) : f.natOff.includes(v) ? f.natOff.filter((x) => x !== v) : [...f.natOff, v],
          })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {owner && <SelectBox label="상태" value={f.status} options={TRAVEL_STATUS_FILTERS} onChange={(status) => set({ status })} />}
        <SelectBox label="정렬" value={f.sort} options={TRAVEL_SORTS} onChange={(sort) => set({ sort })} />
      </div>
      {view.length === 0 && unpriced.length === 0 ? (
        <Empty>{items.length ? "조건에 맞는 상품이 없습니다. 필터를 풀어 보세요." : "아직 수집 전입니다."}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.map((p) => <ProductCard key={p.key} product={p} base={base} avg={avg} owner={owner} onMark={actions.onMark} />)}
          {unpriced.map((item) => <PlainCard key={item.id} board="travel" item={item} owner={owner} actions={actions} />)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        가격은 모두 성인 1인 기준(2인 1실, 유류·세금 포함, 현지 경비 별도)입니다. 상품마다 출발일별로 가격이 낮은 5개까지(같은 가격은 모두) 보입니다.
      </p>
    </div>
  );
}

// travel-board.html:197-206 상품 줄과 출발 칩. 출발별 귀국일·잔여석·표시는 펼쳐 본다.
function ProductCard({ product: p, base, avg, owner, onMark }: {
  product: TravelView;
  base: TravelBase | null;
  avg: Record<string, number>;
  owner: boolean;
  onMark: (id: number, input: SutoMarkInput) => Promise<string | null>;
}) {
  const off = discountOf(base, p, p.best);
  const baseline = base ? basePrice(base, p.kind, p.best.days) : null;
  const avgOfDep = (days: number) => avg[baseKey(p.nation, p.kind, days)];
  const bestAvg = avgOfDep(p.best.days);
  const days = [...new Set(p.ds.map((d) => d.days))].sort((a, b) => a - b);
  const marked = p.ds.filter((d) => { const s = markOf(d.item); return s && s !== "패스"; }).length;

  return (
    <RowCard>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <b>{p.nation && p.nation !== p.dest ? `${p.nation} · ${p.dest}` : p.dest}</b>
            <span className="text-muted-foreground">{p.src}</span>
            {p.kind && <span className="rounded-full bg-muted px-2 text-xs">{p.kind}</span>}
            {off !== null && off > 0 && <span className="text-xs font-semibold text-primary">기준보다 {off}%↓</span>}
          </p>
          {isHttps(p.best.item.url)
            ? <a href={p.best.item.url} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium hover:underline">{p.title}</a>
            : <p className="font-medium">{p.title}</p>}
          <p className="text-xs text-muted-foreground">
            {p.agency && p.agency !== p.src ? `${p.agency} · ` : ""}{p.from} 출발 · {days.length > 1 ? `${days[0]}~${days[days.length - 1]}` : days[0]}일
          </p>
        </div>
        <div className="grid shrink-0 justify-items-end text-right">
          <span className="font-mono text-lg font-semibold">{formatWon(p.best.price1)}~</span>
          <small className="text-xs text-muted-foreground">2인 {(p.best.price1 * 2).toLocaleString("ko-KR")}~</small>
          {baseline !== null && <small className="text-xs text-muted-foreground">{p.best.days}일 기준 1인 {formatMan(baseline)}</small>}
          {bestAvg !== undefined && <small className="text-xs text-muted-foreground">최근 14일 평균 {formatMan(bestAvg)}</small>}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {p.ds.map((d) => {
          const chip = (
            <>
              {formatDay(d.dep)} <b>{formatMan(d.price1)}</b> <span className="text-muted-foreground">연차{d.leave ?? "?"}</span>
              {owner && markOf(d.item) && <span className="ml-1 rounded bg-muted px-1 text-xs">{markOf(d.item)}</span>}
            </>
          );
          const cls = cn("rounded-md border px-2 py-1 text-sm", d === p.best && "border-primary font-semibold");
          return isHttps(d.item.url)
            ? <a key={d.item.id} href={d.item.url} target="_blank" rel="noopener noreferrer" className={cn(cls, "cursor-pointer hover:bg-muted")}>{chip}</a>
            : <span key={d.item.id} className={cls}>{chip}</span>;
        })}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          출발일별 귀국일·잔여석{owner ? "·관심·예약 표시와 메모" : ""} ({p.ds.length}){owner && marked ? ` · 표시 ${marked}` : ""}
        </summary>
        <ul className="mt-2 space-y-3">
          {p.ds.map((d) => (
            <li key={d.item.id} className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {owner && <ItemId item={d.item} />}{formatDay(d.dep)} ~ {formatDay(d.ret)} · 연차 {d.leave ?? "?"}일 · {formatWon(d.price1)}
                {avgOfDep(d.days) !== undefined && ` · 평균 ${formatMan(avgOfDep(d.days) ?? 0)}`}
                {d.seats !== null && ` · 잔여 ${d.seats}석`}
              </p>
              {owner && <MarkEditor board="travel" item={d.item} onChange={onMark} />}
            </li>
          ))}
        </ul>
      </details>
    </RowCard>
  );
}
