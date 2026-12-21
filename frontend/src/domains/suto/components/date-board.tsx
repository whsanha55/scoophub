"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDay, isHttps, markOf, naverMap, str } from "../lib/board";
import {
  AVAIL_OPTIONS, DATE_CATS, DATE_COSTS, DATE_DEFAULT, DATE_MINS, DATE_REGIONS, DATE_SORTS, DATE_STATUSES, DATE_THEMES, WEEKDAYS,
  applyEndsWithinWeek, availLabel, availOf, availSummary, availToSave, dateGone, dateStub, dateView, toDateRow, wonText,
  type Avail, type DateFilter, type DateRow,
} from "../lib/date";
import type { SutoItem } from "../types";
import { OwnerTools, type OnSetting, type OwnerActions } from "./item-card";
import { Check, Chips, Empty, ExtLink, Fields, ItemId, RowCard, Search, SelectBox, Stats, Tags } from "./parts";

interface BoardProps {
  items: SutoItem[];
  settings: Record<string, unknown>;
  owner: boolean;
  today: string;
  actions: OwnerActions;
  onSetting: OnSetting;
}

// 데이트 달력: 마감순, 신청 마감 지난 것·패스 숨김이 기본(date-board.html:125,130,159-160)
export function DateBoard({ items, settings, owner, today, actions, onSetting }: BoardProps) {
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
      {owner && <AvailEditor avail={availOf(settings.avail)} today={today} onSetting={onSetting} />}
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
      <h3 className="text-base font-bold">{owner && <ItemId item={r.item} />}{r.title}</h3>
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
      {owner && r.rush && <CalRequest row={r} onMark={actions.onMark} />}
      {owner && <OwnerTools board="date" item={r.item} {...actions} />}
    </RowCard>
  );
}

// date-board.html:189,251 선착순 항목만: 누르면 다음 회차가 오너 캘린더에 오픈 시각을 등록한다(mark.data.calReq).
// 등록되면 자동화가 data.cal 에 기록을 남기고 버튼은 잠긴다.
function CalRequest({ row: r, onMark }: { row: DateRow; onMark: OwnerActions["onMark"] }) {
  const calReq = r.item.mark?.data.calReq === true;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    setError(await onMark(r.item.id, { status: r.item.mark?.status ?? null, data: { calReq: !calReq } }));
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="xs"
        variant={calReq || r.cal ? "default" : "outline"}
        aria-pressed={calReq || !!r.cal}
        disabled={busy || !!r.cal}
        onClick={toggle}
        className="cursor-pointer"
      >
        📅 {r.cal ? "캘린더 등록됨" : calReq ? "캘린더 등록 대기 (다음 회차)" : "캘린더 등록"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}

// date-board.html:111-116,221-236 내 가능 일정(date/avail). 바꾸면 바로 저장한다.
function AvailEditor({ avail, today, onSetting }: { avail: Avail; today: string; onSetting: OnSetting }) {
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 값 전체를 보내므로, 앞 저장이 끝나기 전 다음 변경이 옛 값 위에 덮지 않게 저장 중엔 잠근다
  const save = async (next: Avail) => {
    setBusy(true);
    setError(await onSetting("avail", availToSave(next, today)));
    setBusy(false);
  };
  const exc = Object.keys(availToSave(avail, today).exc).sort();

  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        내 가능 일정 <small className="font-normal text-muted-foreground">{availSummary(avail, today)}</small>
      </summary>
      <div className="mt-2 space-y-3">
        <p className="text-xs text-muted-foreground">
          &apos;봇 신청&apos;한 항목은 메모에 날짜가 없으면 이 일정에 맞는 가장 빠른 회차로 신청합니다. 바꾸면 바로 저장됩니다.
        </p>
        <fieldset disabled={busy} className="space-y-3">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {avail.week.map((t, i) => (
            <SelectBox
              key={WEEKDAYS[i]}
              label={WEEKDAYS[i] ?? ""}
              value={t}
              options={AVAIL_OPTIONS}
              onChange={(v) => save({ ...avail, week: avail.week.map((x, j) => (j === i ? v : x)) })}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-1.5">
            <span className="text-muted-foreground">예외 날짜</span>
            <input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} className="h-8 rounded-md border bg-background px-2" />
          </label>
          <SelectBox label="그날은" value={time} options={AVAIL_OPTIONS} onChange={setTime} />
          <Button
            size="xs"
            variant="outline"
            disabled={!day || day < today}
            onClick={() => save({ ...avail, exc: { ...avail.exc, [day]: time } })}
            className="cursor-pointer"
          >
            예외 추가
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {exc.length ? exc.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={`${formatDay(k)} 예외 지우기`}
              onClick={() => save({ ...avail, exc: Object.fromEntries(Object.entries(avail.exc).filter(([x]) => x !== k)) })}
              className="min-h-8 cursor-pointer rounded-full border bg-card px-3 text-sm hover:bg-muted"
            >
              {formatDay(k)} {availLabel(avail.exc[k] ?? "")} ✕
            </button>
          )) : <span className="text-xs text-muted-foreground">예외 없음</span>}
        </div>
        </fieldset>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    </details>
  );
}
