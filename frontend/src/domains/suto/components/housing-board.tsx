"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { countBy, formatDay, isHttps, naverMap } from "../lib/board";
import {
  HOUSING_HEADINGS, HOUSING_TABS, areaText, eok, housingDefault, housingPass, housingStub, pubKind, rangeOf,
  regionMatch, regionOptions, supplyText, toHousingRow, type HousingFilter, type HousingRow, type HousingTab,
} from "../lib/housing";
import type { SutoItem } from "../types";
import { OwnerTools, PlainCard, type OwnerActions } from "./item-card";
import { Check, Chips, Empty, ExtLink, Fields, ItemId, RowCard, Stats, Tags, type BoardViews, type StatTile } from "./parts";

interface BoardProps {
  items: SutoItem[];
  views: BoardViews;
  stats: StatTile[];
  owner: boolean;
  today: string;
  actions: OwnerActions;
}

const isSec = (key: string): key is HousingTab => HOUSING_TABS.some(([t]) => t === key);

// 청약 달력: 탭 = 서버 보기(무순위 기본·일반분양·공공, 구역 없는 항목은 기타) + 탭별 칩. 마감 지난 공고는 서버가 뺀다.
export function HousingBoard({ items, views, stats, owner, today, actions }: BoardProps) {
  const rows = useMemo(() => items.map(toHousingRow), [items]);
  const [filters, setFilters] = useState<Record<HousingTab, HousingFilter>>({
    apt: housingDefault("apt"), sale: housingDefault("sale"), pub: housingDefault("pub"),
  });
  const tab = views.loaded;
  const set = (patch: Partial<HousingFilter>) =>
    isSec(tab) && setFilters((prev) => ({ ...prev, [tab]: { ...prev[tab], ...patch } }));

  return (
    <div className="space-y-4">
      <Stats tiles={stats} />
      <div role="tablist" aria-label="보기" className="grid grid-cols-3 gap-1.5 sm:flex">
        {views.views.map((v) => (
          <button
            key={v.key}
            role="tab"
            type="button"
            aria-selected={views.current === v.key}
            onClick={() => views.onView(v.key)}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-200",
              views.current === v.key ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
            )}
          >
            {v.label}
            <b className="font-mono">{v.count}</b>
          </button>
        ))}
      </div>
      {isSec(tab) ? (
        <SecView tab={tab} rows={rows} f={filters[tab]} set={set} owner={owner} today={today} actions={actions} />
      ) : (
        // 구역(apt·sale·pub)이 없는 항목(웹에서 직접 넣은 항목 등)은 단순 카드로 보인다
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((r) => <PlainCard key={r.item.id} board="housing" item={r.item} owner={owner} actions={actions} />)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        일정은 청약홈, LH 청약플러스, SH, 서울 청년안심주택에서 하루 한 번 가져옵니다. 일정은 바뀔 수 있으니 신청 전에 모집공고문을 확인하세요.
        무주택·소득·거주지 요건은 공고마다 다르며 이 페이지는 자격을 판단하지 않습니다.
      </p>
    </div>
  );
}

// 탭 하나: 탭별 칩과 카드. 칩 건수는 받은 탭 안에서 센다
function SecView({ tab, rows, f, set, owner, today, actions }: {
  tab: HousingTab;
  rows: HousingRow[];
  f: HousingFilter;
  set: (patch: Partial<HousingFilter>) => void;
  owner: boolean;
  today: string;
  actions: OwnerActions;
}) {
  const view = rows.filter((r) => housingPass(r, tab, f, today));
  const regions = regionOptions(tab);
  const regionCount = countBy(rows, regions, regionMatch);
  const kinds = ["전체", ...new Set(rows.map(pubKind))];
  return (
    <>
      <h2 className="text-lg font-bold">{HOUSING_HEADINGS[tab]}</h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Chips label="지역" options={regions.map((v) => ({ value: v, count: regionCount[v] }))} isOn={(v) => f.reg === v} onToggle={(v) => set({ reg: v })} />
        {tab === "apt" && (
          <Chips
            label="접수 상태"
            options={["전체", "접수 중", "예정"].map((v) => ({ value: v, count: rows.filter((r) => housingPass(r, "apt", { ...f, st: v }, today)).length }))}
            isOn={(v) => f.st === v}
            onToggle={(v) => set({ st: v })}
          />
        )}
        {tab === "sale" && (
          <>
            <Chips
              label="종류"
              options={["전체", "아파트", "오피스텔"].map((v) => ({ value: v, count: v === "전체" ? rows.length : rows.filter((r) => r.src === v).length }))}
              isOn={(v) => f.src === v}
              onToggle={(v) => set({ src: v })}
            />
            <Check label="분양가상한제만" checked={f.cap} onChange={(cap) => set({ cap })} />
            <Check label="59㎡ 이상" checked={f.m59} onChange={(m59) => set({ m59 })} />
          </>
        )}
        {tab === "pub" && (
          <Chips
            label="유형"
            options={kinds.map((v) => ({ value: v, count: v === "전체" ? rows.length : rows.filter((r) => pubKind(r) === v).length }))}
            isOn={(v) => f.kind === v}
            onToggle={(v) => set({ kind: v })}
          />
        )}
        {owner && tab !== "apt" && <Check label="알림 기준만" checked={f.ok} onChange={(ok) => set({ ok })} />}
      </div>
      {view.length === 0 ? (
        <Empty>{rows.length ? "조건에 맞는 공고가 없습니다." : "지금 올라온 공고가 없습니다."}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.map((r) => <HousingCard key={r.item.id} row={r} owner={owner} today={today} actions={actions} />)}
        </div>
      )}
    </>
  );
}

const PUB_SOURCES = ["LH", "SH", "청년안심"];

// ipo-board.html:128-144 무순위(aptRow)와 분양·공공(houseRow) 카드
function HousingCard({ row: r, owner, today, actions }: { row: HousingRow; owner: boolean; today: string; actions: OwnerActions }) {
  const apt = r.sec === "apt";
  const when = apt || !(r.sp || r.r1)
    ? (r.start ? rangeOf(r.start, r.end) : apt ? "" : "공고문에서 확인")
    : [r.sp && `특별공급 ${formatDay(r.sp)}`, r.r1 && `1순위 ${formatDay(r.r1)}`].filter(Boolean).join(" · ");
  const mapQuery = r.addr.replace(/[([].*$/, "").replace(/\s*일원\s*$/, "").trim();
  const prices = apt
    ? r.prices.map((p) => `${p.type} ${eok(p.price)}${p.movein ? ` (입주 ${p.movein})` : ""}`).join(" / ")
    : r.prices.map((p) => `${p.type} ${eok(p.price)}`).join(" / ") + (r.prices[0]?.movein ? ` (입주 ${r.prices[0].movein})` : "");
  const sourceLabel = PUB_SOURCES.includes(r.src) ? `${r.src} 공고` : "청약홈 공고";

  return (
    <RowCard stub={housingStub(r, today)}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-base font-bold">{owner && <ItemId item={r.item} />}{r.item.title}</h3>
        <Tags tags={[r.region, r.type, r.cap && "분양가상한제", owner && r.ok && "알림 대상"]} />
      </div>
      <Fields
        rows={[
          ["접수", when],
          ["위치", r.addr && <>{r.addr}{mapQuery && <> <ExtLink href={naverMap(mapQuery)}>네이버 지도</ExtLink></>}</>],
          ["공급", [supplyText(r), r.builder].filter(Boolean).join(" · ")],
          ["전용면적", areaText(r)],
          ["분양가", prices],
          ["전세금·보증금", r.rent],
          ["발표 · 계약", [r.result && `발표 ${formatDay(r.result)}`, r.contract && `계약 ${formatDay(r.contract)}`].filter(Boolean).join(" · ")],
        ]}
      />
      {r.lines.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">공고문 요약</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5 break-words">
            {r.lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">자동 요약입니다. (p.N)은 공고문 쪽 번호이니 신청 전 원문을 확인하세요.</p>
        </details>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {isHttps(r.item.url) && <ExtLink href={r.item.url}>{sourceLabel}</ExtLink>}
        {isHttps(r.pdf) && <ExtLink href={r.pdf}>모집공고문</ExtLink>}
      </div>
      {owner && <OwnerTools board="housing" item={r.item} {...actions} />}
    </RowCard>
  );
}
