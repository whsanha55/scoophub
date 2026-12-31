"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useAuth } from "@/shared/hooks/use-auth";
import { useActionEvents, useActionSummary, useActions } from "../hooks/use-actions";
import { LOGIN_REQUIRED, useSutoBoards } from "../hooks/use-suto";
import { actionTotals, eventDays, periods, pickFrom, pickTo, platformCounts, platformLabel, RESULT_LABELS, type Period } from "../lib/actions";
import { dateKey } from "../lib/board";
import type { SutoAction, SutoActionSummary, SutoActionType } from "../types";
import { ActionList, EventList, RESULT_TONE } from "./action-list";
import { Chips, Empty, Stats } from "./parts";
import { ACTIONS, SutoNav } from "./suto-nav";

const ALL = { value: "", label: "전체" };
const RESULTS = (Object.keys(RESULT_LABELS) as SutoAction["result"][]).map((value) => ({ value, label: RESULT_LABELS[value], tone: RESULT_TONE[value] }));

// 응모 행동 기록(오너 전용, 조회만). 자동화가 응모하면서 한 행동을 할 때마다 한 줄씩 넣는다.
// 이벤트별(응모한 이벤트 한 줄씩)이 기본이고, 시간순은 행동 하나씩. 날짜는 두 보기가 같이 쓰고 기본은 오늘 하루.
export function ActionsView() {
  const { user, loading: authLoading } = useAuth();
  const owner = Boolean(user?.is_super);
  const { boards } = useSutoBoards(owner, !authLoading);
  const today = useMemo(() => dateKey(new Date()), []);
  const [period, setPeriod] = useState<Period>(() => pickFrom(today));
  const { data: summary, error: summaryError } = useActionSummary(owner, period);
  const types = summary?.types ?? (summaryError ? [] : null); // 타입 이름이 오기 전에는 목록을 안 보인다

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;

  return (
    <div className="space-y-4">
      <SutoNav current={ACTIONS} boards={boards} owner={owner} />
      <h1 className="text-2xl font-bold">행동 기록</h1>
      {!owner || summaryError === LOGIN_REQUIRED ? (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">{LOGIN_REQUIRED}</p>
          <Button nativeButton={false} render={<a href="/login" />} className="cursor-pointer">로그인</Button>
        </div>
      ) : (
        <Tabs defaultValue="events" className="gap-4">
          <TabsList aria-label="보는 방법">
            <TabsTrigger value="events" className="cursor-pointer px-4">이벤트별</TabsTrigger>
            <TabsTrigger value="time" className="cursor-pointer px-4">시간순</TabsTrigger>
          </TabsList>
          <PeriodPicker period={period} today={today} onChange={setPeriod} />
          {summaryError && <p role="alert" className="text-sm text-destructive">{summaryError}</p>}
          {!types ? <Skeleton className="h-40 rounded-xl" /> : (
            <>
              <TabsContent value="events" className="space-y-4"><EventsPanel types={types} period={period} /></TabsContent>
              <TabsContent value="time" className="space-y-4"><TimePanel types={types} summary={summary} period={period} /></TabsContent>
            </>
          )}
        </Tabs>
      )}
    </div>
  );
}

const dayTitle = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;

function periodTitle({ from, to }: Period) {
  if (!from && !to) return "전체 기간";
  if (from === to) return dayTitle(from);
  return `${from && dayTitle(from)} ~ ${to && dayTitle(to)}`.trim();
}

const DATE_INPUT = "h-8 cursor-pointer rounded-md border bg-background px-2 text-sm";

function PeriodPicker({ period, today, onChange }: { period: Period; today: string; onChange: (period: Period) => void }) {
  const presets = periods(today);
  const current = presets.find((p) => p.period.from === period.from && p.period.to === period.to)?.label;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Chips
        label="날짜"
        options={presets.map((p) => ({ value: p.label }))}
        isOn={(v) => v === current}
        onToggle={(v) => onChange(presets.find((p) => p.label === v)!.period)}
      />
      <div role="group" aria-label="날짜 직접 고르기" className="flex items-center gap-1.5">
        <input type="date" aria-label="시작일" value={period.from} max={today} onChange={(e) => onChange(pickFrom(e.target.value))} className={DATE_INPUT} />
        <span aria-hidden className="text-muted-foreground">~</span>
        <input type="date" aria-label="종료일" value={period.to} max={today} onChange={(e) => onChange(pickTo(period, e.target.value))} className={DATE_INPUT} />
      </div>
    </div>
  );
}

function EventsPanel({ types, period }: { types: SutoActionType[]; period: Period }) {
  const [platform, setPlatform] = useState("");
  const { events, counts, done, error, loading, loadingMore, more } = useActionEvents({ ...period, platform }, true);
  const oneDay = period.from !== "" && period.from === period.to;
  // 고른 플랫폼이 이 기간에 없어도 무엇으로 거르는지 보이게 0건으로 남긴다
  const gone = platform && !counts?.platforms.some((p) => p.platform === platform) ? [{ platform, count: 0 }] : [];
  return (
    <>
      {counts && (
        <section aria-label="플랫폼별 응모" className="space-y-1.5">
          <h2 className="text-xs text-muted-foreground">{periodTitle(period)} 응모 · 누르면 그 플랫폼만</h2>
          <Stats
            tiles={[{ platform: "", count: counts.total }, ...counts.platforms, ...gone].map((p) => ({
              label: p.platform || ALL.label,
              value: p.count,
              pressed: p.platform === platform,
              onClick: () => setPlatform(p.platform),
            }))}
          />
        </section>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!events && loading && <Skeleton className="h-40 rounded-xl" />}
      {events?.length === 0 && <Empty>응모한 이벤트가 없습니다</Empty>}
      {events && eventDays(events).map((d) => (
        <section key={d.day} aria-label={dayTitle(d.day)} className={cn("space-y-2 transition-opacity duration-200", loading && "opacity-60")}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-lg font-bold">{dayTitle(d.day)} {d.applied}건 응모</h2>
            <span className="text-sm text-muted-foreground">
              {!oneDay && !platform && platformCounts(d.events).map((p) => `${p.platform} ${p.count} · `)}행동 {d.actions}개
            </span>
            {d.missing > 0 && <span className="text-sm font-semibold text-tone-orange-fg">기록 없음 {d.missing}건</span>}
          </div>
          <EventList events={d.events} types={types} />
        </section>
      ))}
      {events && !done && <More loading={loadingMore} disabled={loadingMore || loading} onClick={more} />}
    </>
  );
}

function TimePanel({ types, summary, period }: { types: SutoActionType[]; summary: SutoActionSummary | null; period: Period }) {
  const [platform, setPlatform] = useState("");
  const [action, setAction] = useState("");
  const [result, setResult] = useState("");
  const { items, done, error, loading, loadingMore, more } = useActions({ ...period, platform, action, result }, true);
  return (
    <>
      {summary && (
        <section aria-label="행동 건수" className="space-y-1.5">
          <h2 className="text-xs text-muted-foreground">{periodTitle(period)}{platform && ` · ${platformLabel(platform)}`}</h2>
          <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {actionTotals(summary.counts, platform).map((t) => (
              <Card key={t.label} size="sm" className="gap-0.5 px-4">
                <dt className="text-xs text-muted-foreground">{t.label}</dt>
                <dd className={cn("text-xl font-bold tabular-nums", t.alert && t.value > 0 && "text-destructive")}>{t.value}</dd>
              </Card>
            ))}
          </dl>
        </section>
      )}
      <div className="space-y-2">
        {summary && (
          <>
            <Chips label="플랫폼" options={[ALL, ...summary.platforms.map((value) => ({ value, label: platformLabel(value) }))]} isOn={(v) => v === platform} onToggle={setPlatform} />
            <Chips label="행동" options={[ALL, ...summary.types.map((t) => ({ value: t.action, label: t.title }))]} isOn={(v) => v === action} onToggle={setAction} />
          </>
        )}
        <Chips label="결과" options={[ALL, ...RESULTS]} isOn={(v) => v === result} onToggle={setResult} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!items && loading && <Skeleton className="h-40 rounded-xl" />}
      {items?.length === 0 && <Empty>기록된 행동이 없습니다</Empty>}
      {items && items.length > 0 && (
        <div className={cn("transition-opacity duration-200", loading && "opacity-60")}>
          <ActionList actions={items} types={types} showItem />
        </div>
      )}
      {items && !done && <More loading={loadingMore} disabled={loadingMore || loading} onClick={more} />}
    </>
  );
}

function More({ loading, disabled, onClick }: { loading: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" disabled={disabled} onClick={onClick} className="w-full cursor-pointer">
      {loading ? "불러오는 중…" : "더 보기"}
    </Button>
  );
}
