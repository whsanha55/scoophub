"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/shared/hooks/use-auth";
import { useSutoBoard, useSutoBoards } from "../hooks/use-suto";
import { groupTravel, nextMonths, priceOf } from "../lib/board";
import { ItemCard } from "./item-card";
import { OwnerPanel } from "./owner-panel";
import { TravelProductCard } from "./travel-product-card";

// 월 필터는 출발·방문일이 있는 보드에만 둔다.
const MONTH_BOARDS = new Set(["travel", "date"]);

export function SutoBoardView({ board }: { board: string }) {
  const { user, loading: authLoading } = useAuth();
  const owner = Boolean(user?.is_super);
  const ready = !authLoading;
  const [month, setMonth] = useState("");
  const { boards } = useSutoBoards(owner, ready);
  const view = useSutoBoard(board, month, owner, ready);
  const months = useMemo(() => nextMonths(new Date()), []);
  // 여행은 1인가가 있는 출발만 상품으로 묶고, 가격 없는 항목(직접 넣은 항목 등)은 일반 카드로 보인다.
  const travel = board === "travel";
  const items = useMemo(() => view.data?.items ?? [], [view.data]);
  const products = useMemo(() => (travel ? groupTravel(items.filter((i) => priceOf(i) !== null)) : []), [travel, items]);
  const cards = travel ? items.filter((i) => priceOf(i) === null) : items;

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;

  return (
    <div className="space-y-4">
      <nav aria-label="보드 바로가기" className="flex flex-wrap gap-1">
        {boards.map((b) => (
          <Link
            key={b.board}
            href={`/suto/${b.board}`}
            aria-current={b.board === board ? "page" : undefined}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors duration-200",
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
        <h1 className="text-2xl font-bold">{view.data?.title ?? "보드"}</h1>
        {view.data?.updated_at && (
          <span className="text-sm text-muted-foreground">
            반영 {new Date(view.data.updated_at).toLocaleString("ko-KR")}
          </span>
        )}
      </div>

      {MONTH_BOARDS.has(board) && (
        <div className="flex flex-wrap gap-1">
          {["", ...months].map((m) => (
            <Button
              key={m || "all"}
              size="sm"
              variant={month === m ? "default" : "outline"}
              aria-pressed={month === m}
              onClick={() => setMonth(m)}
              className="cursor-pointer"
            >
              {m ? `${Number(m.slice(5))}월` : "전체"}
            </Button>
          ))}
        </div>
      )}

      {owner && view.data && (
        <OwnerPanel
          settings={view.data.settings}
          errors={view.errors}
          onCreate={view.createItem}
          onChangeSetting={view.changeSetting}
        />
      )}

      {view.error && <p className="py-12 text-center text-muted-foreground">{view.error}</p>}
      {view.loading && !view.data && <Skeleton className="h-40 rounded-xl" />}
      {view.data && view.data.items.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">보일 항목이 없습니다</p>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {products.map((p) => (
          <TravelProductCard key={p.key} product={p} owner={owner} onMark={view.changeMark} />
        ))}
        {cards.map((item) => (
          <ItemCard
            key={item.id}
            board={board}
            item={item}
            owner={owner}
            onMark={view.changeMark}
            onRemove={view.removeItem}
          />
        ))}
      </div>
    </div>
  );
}
