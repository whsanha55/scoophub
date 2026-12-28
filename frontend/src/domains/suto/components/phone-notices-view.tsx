"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useAuth } from "@/shared/hooks/use-auth";
import { usePhoneNotices } from "../hooks/use-phone-notices";
import { LOGIN_REQUIRED, useSutoBoards } from "../hooks/use-suto";
import type { SutoPhoneNotice } from "../types";
import { Chips, Empty } from "./parts";
import { PHONE, SutoNav } from "./suto-nav";

const STATE_TONE: Record<SutoPhoneNotice["state"], Tone> = { 대기: "orange", 보냄: "green", "안 보냄": "gray" };
const SEARCH_DELAY_MS = 300;

// 서브폰 알림 기록(오너 전용, 조회만). 자동화가 매시 폰 알림을 여기 저장하고 닫는다. 디스코드로는 중요한 것만 간다.
export function PhoneNoticesView() {
  const { user, loading: authLoading } = useAuth();
  const owner = Boolean(user?.is_super);
  const { boards } = useSutoBoards(owner, !authLoading);
  const [state, setState] = useState("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const { items, done, error, loading, loadingMore, more } = usePhoneNotices(state, q, owner);

  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [typed]);

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;

  return (
    <div className="space-y-4">
      <SutoNav current={PHONE} boards={boards} owner={owner} />
      <h1 className="text-2xl font-bold">폰 알림</h1>
      {!owner || error === LOGIN_REQUIRED ? (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">{LOGIN_REQUIRED}</p>
          <Button nativeButton={false} render={<a href="/login" />} className="cursor-pointer">로그인</Button>
        </div>
      ) : (
        <>
          <input
            type="search"
            value={typed}
            placeholder="검색 — 앱·보낸 사람·내용"
            aria-label="검색"
            onChange={(e) => setTyped(e.target.value)}
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          />
          <Chips
            label="디스코드"
            options={[{ value: "", label: "전체" }, ...Object.entries(STATE_TONE).map(([value, tone]) => ({ value, tone }))]}
            isOn={(v) => v === state}
            onToggle={setState}
          />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {!items && loading && <Skeleton className="h-40 rounded-xl" />}
          {items?.length === 0 && <Empty>알림이 없습니다</Empty>}
          {items && items.length > 0 && (
            <ul className={cn("space-y-2 transition-opacity duration-200", loading && "opacity-60")}>
              {items.map((n) => <NoticeCard key={n.id} notice={n} />)}
            </ul>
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

// 받은 글은 모르는 사람도 보낼 수 있어 주소를 링크로 만들지 않고 글 그대로 보인다.
function NoticeCard({ notice: n }: { notice: SutoPhoneNotice }) {
  return (
    <li>
      <Card size="sm" className="gap-1.5 px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Badge variant="outline">{n.app}</Badge>
          <span className="min-w-0 font-semibold wrap-anywhere">{n.sender}{n.room && ` · ${n.room}`}</span>
          <time dateTime={n.received_at} className="ml-auto text-xs text-muted-foreground">
            {new Date(n.received_at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}
          </time>
        </div>
        {n.body && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{n.body}</p>}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Badge variant={STATE_TONE[n.state]}>{n.state}</Badge>
          {n.reason}
        </p>
      </Card>
    </li>
  );
}
