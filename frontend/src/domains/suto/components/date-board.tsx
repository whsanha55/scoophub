"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { formatDay, isHttps, markOf, naverMap, str } from "../lib/board";
import {
  DATE_CATS, DATE_COSTS, DATE_DEFAULT, DATE_MINS, DATE_REGIONS, DATE_SORTS, DATE_STATUSES, DATE_THEMES, applyEndsWithinWeek,
  dateGone, dateStub, dateView, toDateRow, wonText, type DateFilter, type DateRow,
} from "../lib/date";
import type { SutoItem } from "../types";
import { OwnerTools, type OwnerActions } from "./item-card";
import { Check, Chips, Empty, ExtLink, Fields, RowCard, Search, SelectBox, Stats, Tags } from "./parts";

interface BoardProps {
  items: SutoItem[];
  owner: boolean;
  today: string;
  actions: OwnerActions;
}

// 데이트 달력: 마감순, 신청 마감 지난 것·패스 숨김이 기본(date-board.html:125,130,159-160)
export function DateBoard({ items, owner, today, actions }: BoardProps) {
  const rows = useMemo(() => items.map(toDateRow), [items]);
  const [f, setF] = useState<DateFilter>(DATE_DEFAULT);
  const set = (patch: Partial<DateFilter>) => setF((prev) => ({ ...prev, ...patch }));
  const view = dateView(rows, f, today);

  // date-board.html:206-212
  const tiles = [
    { label: "7일 안 신청 마감", value: rows.filter((r) => applyEndsWithinWeek(r, today)).length },
    { label: "무료 행사", value: rows.filter((r) => r.free && !dateGone(r, today)).length },
    ...(owner ? [{ label: "관심·신청", value: rows.filter((r) => ["관심", "봇 신청", "신청함", "확정"].includes(markOf(r.item))).length }] : []),
  ];

  return (
    <div className="space-y-4">
      <Stats tiles={tiles} />
      <div className="space-y-2">
        <Chips
          label="분류"
          options={DATE_CATS.map((c) => ({ value: c, count: c === "전체" ? rows.length : rows.filter((r) => r.cat === c).length }))}
          isOn={(v) => f.cat === v}
          onToggle={(v) => set({ cat: v })}
        />
        <Chips
          label="지역"
          options={DATE_REGIONS.map((c) => ({ value: c, count: c === "전체 지역" ? rows.length : rows.filter((r) => r.region === c).length }))}
          isOn={(v) => f.region === v}
          onToggle={(v) => set({ region: v })}
        />
        <Chips
          label="테마"
          options={DATE_THEMES.map((c) => ({ value: c, count: c === "전체 테마" ? rows.length : rows.filter((r) => r.themes.includes(c)).length }))}
          isOn={(v) => f.theme === v}
          onToggle={(v) => set({ theme: v })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SelectBox label="2인 비용" value={f.cost} options={DATE_COSTS} onChange={(cost) => set({ cost })} />
        <SelectBox label="이동 시간" value={f.mins} options={DATE_MINS} onChange={(mins) => set({ mins })} />
        <SelectBox label="정렬" value={f.sort} options={DATE_SORTS} onChange={(sort) => set({ sort })} />
        {owner && (
          <SelectBox
            label="내 상태"
            value={f.status}
            options={["전체", "표시 안 함", ...DATE_STATUSES].map((s) => [s, s])}
            onChange={(status) => set({ status })}
          />
        )}
        <Check label="선착순 오픈만" checked={f.rush} onChange={(rush) => set({ rush })} />
        <Check label="후기·제출 없이" checked={f.noReview} onChange={(noReview) => set({ noReview })} />
        <Check label="신청 없이 바로" checked={f.walkin} onChange={(walkin) => set({ walkin })} />
        <Check label="지난 것·패스 숨김" checked={f.hideGone} onChange={(hideGone) => set({ hideGone })} />
        <Search value={f.q} onChange={(q) => set({ q })} placeholder="이름·장소·조건 검색" />
      </div>
      <p className="text-sm text-muted-foreground">{view.length}건 · {DATE_SORTS.find(([k]) => k === f.sort)?.[1]}</p>
      {view.length === 0 ? (
        <Empty>{rows.length ? "조건에 맞는 항목이 없습니다. 필터를 풀어 보세요." : "아직 항목이 없습니다."}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.map((r) => <DateCard key={r.item.id} row={r} owner={owner} today={today} actions={actions} />)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        날짜·가격은 신청 전에 링크에서 다시 확인하세요. &apos;미확인&apos;은 목록이나 검색 결과로만 본 항목입니다.
        2인 비용·혜택 금액·이동 시간은 추정치입니다(공모전 혜택은 1등 기준).
      </p>
    </div>
  );
}

// "2026-12-02" → "12/2"
const monthDay = (key: string) => key.slice(5).replace(/^0/, "").replace("-0", "-").replace("-", "/");

// date-board.html:176-191
function DateCard({ row: r, owner, today, actions }: { row: DateRow; owner: boolean; today: string; actions: OwnerActions }) {
  const status = markOf(r.item);
  const mapQuery = r.mapq || r.place;
  const bot = str(r.item.mark?.data.bot);
  const seenAt = r.src || r.site;
  return (
    <RowCard stub={dateStub(r, today)} dim={dateGone(r, today)}>
      <Tags
        tags={[
          r.site, r.rush && `⏰ 선착순 ${r.rush.slice(5).replace("-", "/")} 오픈`, r.cat, r.region, ...r.themes,
          r.unverified && "미확인", owner && status,
        ]}
      />
      <h3 className="text-base font-bold">{r.title}</h3>
      {r.benefit && <p className={cn("text-sm", r.free && "font-medium text-primary")}>{r.benefit}</p>}
      <Fields
        rows={[
          ["장소", r.place && (
            <>
              {r.place}
              {r.trip && <span className="text-muted-foreground"> · {r.trip}</span>}
              {mapQuery && <> <ExtLink href={naverMap(mapQuery)}>지도</ExtLink></>}
            </>
          )],
          ["2인 예상", r.cost !== null
            ? wonText(r.cost) + (r.value ? ` · 혜택 ${r.cat === "공모전" ? "1등 " : ""}약 ${r.value.toLocaleString("ko-KR")}원` : "")
            : ""],
          ["신청 방법", r.how],
          ["신청 마감", r.applyEnd ? formatDay(r.applyEnd) + (r.applyTime ? ` ${r.applyTime}` : "") : "없음 (현장·바로 이용)"],
          ["방문·이용", r.visit],
          ["조건", r.when],
          ["해야 할 것", r.duty],
          ["경쟁률", r.comp],
          ["봇 결과", owner && bot],
          ["캘린더", owner && r.cal],
          ["조회한 곳", seenAt && <span className="text-xs text-muted-foreground">{seenAt}{r.found ? ` · ${monthDay(r.found)} 조회` : ""}</span>],
        ]}
      />
      {isHttps(r.item.url)
        ? <ExtLink href={r.item.url} className="text-sm">{r.site || "사이트"} 열기</ExtLink>
        : <p className="text-sm text-muted-foreground">링크 없음 — {r.site || "검색"}에서 찾기</p>}
      {owner && <OwnerTools board="date" item={r.item} {...actions} />}
    </RowCard>
  );
}
