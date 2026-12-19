"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/shared/hooks/use-auth";
import { LOGIN_REQUIRED, useSutoBoard, useSutoBoards } from "../hooks/use-suto";
import { dateKey } from "../lib/board";
import { DateBoard } from "./date-board";
import { HousingBoard } from "./housing-board";
import { LedgerBoard } from "./ledger-board";
import { Line2Board } from "./line2-board";
import { TravelBoard } from "./travel-board";

const LEDGER = "suto";

export function SutoBoardView({ board }: { board: string }) {
  const { user, loading: authLoading } = useAuth();
  const owner = Boolean(user?.is_super);
  // 응모 장부는 오너 전용: 오너가 아니면(로그인 만료 포함) 부르지 않고 로그인 안내만 보인다.
  const needsLogin = board === LEDGER && !authLoading && !owner;
  const ready = !authLoading && !needsLogin;
  // 월은 여행만 서버에서 거른다(출발일 기준). 데이트 월 칩은 방문 시작일 기준이라 뺐다.
  const [month, setMonth] = useState("");
  const { boards } = useSutoBoards(owner, !authLoading);
  const view = useSutoBoard(board, board === "travel" ? month : "", owner, ready);
  const today = useMemo(() => dateKey(new Date()), []);
  const items = view.data?.items ?? [];
  const actions = { onMark: view.changeMark, onRemove: view.removeItem };

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;

  const boardBody = () => {
    if (!view.data) return null;
    switch (board) {
      case "housing": return <HousingBoard items={items} owner={owner} today={today} actions={actions} />;
      case "line2": return <Line2Board items={items} settings={view.data.settings} owner={owner} today={today} actions={actions} onSetting={view.saveSetting} />;
      case "date": return <DateBoard items={items} settings={view.data.settings} owner={owner} today={today} actions={actions} onSetting={view.saveSetting} />;
      case "travel": return <TravelBoard items={items} settings={view.data.settings} owner={owner} month={month} onMonth={setMonth} actions={actions} />;
      case LEDGER: return <LedgerBoard items={items} settings={view.data.settings} today={today} actions={actions} onSetting={view.saveSetting} onVerdict={view.changeVerdict} />;
      default: return null;
    }
  };

  return (
    <div className="space-y-4">
      <nav aria-label="보드 바로가기" className="flex gap-1 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap">
        {boards.map((b) => (
          <Link
            key={b.board}
            href={`/suto/${b.board}`}
            aria-current={b.board === board ? "page" : undefined}
            className={cn(
              "shrink-0 cursor-pointer rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors duration-200",
              b.board === board ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              b.hidden && "opacity-60",
            )}
          >
            {b.title}
            {owner && (b.error_count ?? 0) > 0 && <Badge variant="destructive" className="ml-1">{b.error_count}</Badge>}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{view.data?.title ?? (board === LEDGER ? "응모 장부" : "보드")}</h1>
        {view.data?.updated_at && (
          <span className="text-sm text-muted-foreground">
            반영 {new Date(view.data.updated_at).toLocaleString("ko-KR")}
          </span>
        )}
      </div>

      {needsLogin || view.error === LOGIN_REQUIRED ? (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">{LOGIN_REQUIRED}</p>
          <Button nativeButton={false} render={<a href="/login" />} className="cursor-pointer">로그인</Button>
        </div>
      ) : (
        <>
          {owner && view.errors.length > 0 && (
            <section className="space-y-1 rounded-lg border p-3 text-sm">
              <h2 className="font-semibold text-destructive">마지막 반영 이후 오류 {view.errors.length}건</h2>
              <ul className="space-y-0.5">
                {view.errors.map((e) => (
                  <li key={e.id} className="break-all">
                    <span className="text-muted-foreground">{new Date(e.occurred_at).toLocaleString("ko-KR")} {e.source}</span> {e.message}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {view.error && <p className="py-12 text-center text-muted-foreground">{view.error}</p>}
          {view.loading && !view.data && <Skeleton className="h-40 rounded-xl" />}
          {boardBody()}
        </>
      )}
    </div>
  );
}
