"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { countBy, formatDay, isHttps, naverMap } from "../lib/board";
import {
  HOUSING_HEADINGS, HOUSING_TABS, METRO, areaText, eok, housingDefault, housingPass, housingStub, pubKind, rangeOf,
  regionMatch, regionOptions, toHousingRow, type HousingFilter, type HousingRow, type HousingTab,
} from "../lib/housing";
import type { SutoItem } from "../types";
import { OwnerTools, PlainCard, type OwnerActions } from "./item-card";
import { Check, Chips, Empty, ExtLink, Fields, ItemId, RowCard, Stats, Tags } from "./parts";

interface BoardProps {
  items: SutoItem[];
  owner: boolean;
  today: string;
  actions: OwnerActions;
}

// 청약 달력: 탭 3개(무순위 기본) + 탭별 칩. 마감 지난 공고는 서버가 뺀다.
export function HousingBoard({ items, owner, today, actions }: BoardProps) {
  const rows = useMemo(() => items.map(toHousingRow), [items]);
  const [tab, setTab] = useState<HousingTab>("apt");
  const [filters, setFilters] = useState<Record<HousingTab, HousingFilter>>({
    apt: housingDefault("apt"), sale: housingDefault("sale"), pub: housingDefault("pub"),
  });
  const f = filters[tab];
  const set = (patch: Partial<HousingFilter>) => setFilters((prev) => ({ ...prev, [tab]: { ...prev[tab], ...patch } }));

  const bySec = (sec: HousingTab) => rows.filter((r) => r.sec === sec);
  // 구역(apt·sale·pub)이 없는 항목(웹에서 직접 넣은 항목 등)은 탭 밖에 단순 카드로 보인다
  const others = rows.filter((r) => !HOUSING_TABS.some(([t]) => t === r.sec));
  const inTab = bySec(tab);
  const view = inTab.filter((r) => housingPass(r, tab, f, today));
  const regions = regionOptions(tab);
  const regionCount = countBy(inTab, regions, regionMatch);
  const kinds = ["전체", ...new Set(bySec("pub").map(pubKind))];

  // ipo-board.html:151-153. 알림 대상(ok)은 오너 조회에만 있어 오너에게만 보인다.
  const tiles = [
    { label: "수도권 무순위 접수 예정", value: bySec("apt").filter((r) => METRO.includes(r.region)).length },
    ...(owner ? [
      { label: "일반분양 알림 대상", value: bySec("sale").filter((r) => r.ok).length },
      { label: "공공 알림 대상", value: bySec("pub").filter((r) => r.ok).length },
    ] : []),
  ];

  return (
    <div className="space-y-4">
      <Stats tiles={tiles} />
      <div role="tablist" aria-label="보기" className="grid grid-cols-3 gap-1.5 sm:flex">
        {HOUSING_TABS.map(([t, label]) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-200",
              tab === t ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
            )}
          >
            {label}
            <b className="font-mono">{bySec(t).length}</b>
          </button>
        ))}
      </div>
      <h2 className="text-lg font-bold">{HOUSING_HEADINGS[tab]}</h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Chips label="지역" options={regions.map((v) => ({ value: v, count: regionCount[v] }))} isOn={(v) => f.reg === v} onToggle={(v) => set({ reg: v })} />
        {tab === "apt" && (
          <Chips
            label="접수 상태"
            options={["전체", "접수 중", "예정"].map((v) => ({ value: v, count: inTab.filter((r) => housingPass(r, "apt", { ...f, st: v }, today)).length }))}
            isOn={(v) => f.st === v}
            onToggle={(v) => set({ st: v })}
          />
        )}
        {tab === "sale" && (
          <>
            <Chips
              label="종류"
              options={["전체", "아파트", "오피스텔"].map((v) => ({ value: v, count: v === "전체" ? inTab.length : inTab.filter((r) => r.src === v).length }))}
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
            options={kinds.map((v) => ({ value: v, count: v === "전체" ? inTab.length : inTab.filter((r) => pubKind(r) === v).length }))}
            isOn={(v) => f.kind === v}
            onToggle={(v) => set({ kind: v })}
          />
        )}
        {owner && tab !== "apt" && <Check label="알림 기준만" checked={f.ok} onChange={(ok) => set({ ok })} />}
      </div>
      {view.length === 0 ? (
        <Empty>{inTab.length ? "조건에 맞는 공고가 없습니다." : "지금 올라온 공고가 없습니다."}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.map((r) => <HousingCard key={r.item.id} row={r} owner={owner} today={today} actions={actions} />)}
        </div>
      )}
      {others.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {others.map((r) => <PlainCard key={r.item.id} board="housing" item={r.item} owner={owner} actions={actions} />)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        일정은 청약홈, LH 청약플러스, SH, 서울 청년안심주택에서 하루 한 번 가져옵니다. 일정은 바뀔 수 있으니 신청 전에 모집공고문을 확인하세요.
        무주택·소득·거주지 요건은 공고마다 다르며 이 페이지는 자격을 판단하지 않습니다.
      </p>
    </div>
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
          ["공급", [r.units && `${r.units}세대`, r.builder].filter(Boolean).join(" · ")],
          ["전용면적", areaText(r)],
          ["분양가", prices],
          ["발표 · 계약", [r.result && `발표 ${formatDay(r.result)}`, r.contract && `계약 ${formatDay(r.contract)}`].filter(Boolean).join(" · ")],
        ]}
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {isHttps(r.item.url) && <ExtLink href={r.item.url}>{sourceLabel}</ExtLink>}
        {isHttps(r.pdf) && <ExtLink href={r.pdf}>모집공고문</ExtLink>}
      </div>
      {owner && <OwnerTools board="housing" item={r.item} {...actions} />}
    </RowCard>
  );
}
