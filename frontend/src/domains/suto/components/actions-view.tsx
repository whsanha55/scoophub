"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/shared/hooks/use-auth";
import { useActionSummary, useActions } from "../hooks/use-actions";
import { LOGIN_REQUIRED, useSutoBoards } from "../hooks/use-suto";
import { actionTotals, platformLabel, RESULT_LABELS } from "../lib/actions";
import type { SutoAction } from "../types";
import { ActionList, RESULT_TONE } from "./action-list";
import { Chips, Empty } from "./parts";
import { ACTIONS, SutoNav } from "./suto-nav";

const ALL = { value: "", label: "전체" };
const PERIODS = [ALL, { value: "24", label: "24시간" }, { value: "168", label: "7일" }, { value: "720", label: "30일" }];
const RESULTS = (Object.keys(RESULT_LABELS) as SutoAction["result"][]).map((value) => ({ value, label: RESULT_LABELS[value], tone: RESULT_TONE[value] }));

// 응모 행동 기록(오너 전용, 조회만). 자동화가 응모하면서 한 행동을 할 때마다 한 줄씩 넣는다.
export function ActionsView() {
  const { user, loading: authLoading } = useAuth();
  const owner = Boolean(user?.is_super);
  const { boards } = useSutoBoards(owner, !authLoading);
  const [hours, setHours] = useState("");
  const [platform, setPlatform] = useState("");
  const [action, setAction] = useState("");
  const [result, setResult] = useState("");
  const { data: summary, error: summaryError } = useActionSummary(owner);
  const { items, done, error, loading, loadingMore, more } = useActions({ hours, platform, action, result }, owner);

  const types = summary?.types ?? (summaryError ? [] : null); // 타입 이름이 오기 전에는 목록을 안 보인다

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;

  return (
    <div className="space-y-4">
      <SutoNav current={ACTIONS} boards={boards} owner={owner} />
      <h1 className="text-2xl font-bold">행동 기록</h1>
      {!owner || error === LOGIN_REQUIRED ? (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">{LOGIN_REQUIRED}</p>
          <Button nativeButton={false} render={<a href="/login" />} className="cursor-pointer">로그인</Button>
        </div>
      ) : (
        <>
          {summary && (
            <section aria-label="최근 24시간" className="space-y-1.5">
              <h2 className="text-xs text-muted-foreground">최근 24시간{platform && ` · ${platformLabel(platform)}`}</h2>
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
            <Chips label="기간" options={PERIODS} isOn={(v) => v === hours} onToggle={setHours} />
            {summary && (
              <>
                <Chips label="플랫폼" options={[ALL, ...summary.platforms.map((value) => ({ value, label: platformLabel(value) }))]} isOn={(v) => v === platform} onToggle={setPlatform} />
                <Chips label="행동" options={[ALL, ...summary.types.map((t) => ({ value: t.action, label: t.title }))]} isOn={(v) => v === action} onToggle={setAction} />
              </>
            )}
            <Chips label="결과" options={[ALL, ...RESULTS]} isOn={(v) => v === result} onToggle={setResult} />
          </div>
          {(error ?? summaryError) && <p role="alert" className="text-sm text-destructive">{error ?? summaryError}</p>}
          {(!items ? loading : !types) && <Skeleton className="h-40 rounded-xl" />}
          {items?.length === 0 && <Empty>기록된 행동이 없습니다</Empty>}
          {items && items.length > 0 && types && (
            <div className={cn("transition-opacity duration-200", loading && "opacity-60")}>
              <ActionList actions={items} types={types} showItem />
            </div>
          )}
          {items && !done && (
            <Button variant="outline" disabled={loadingMore || loading} onClick={more} className="w-full cursor-pointer">
              {loadingMore ? "불러오는 중…" : "더 보기"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
