"use client";

import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useActionSummary, useActions } from "../hooks/use-actions";
import { actionDetail, actionTitle, platformLabel, RESULT_LABELS, SOURCE_LABELS } from "../lib/actions";
import type { SutoAction, SutoActionType, SutoItem } from "../types";

export const RESULT_TONE: Record<SutoAction["result"], Tone> = { ok: "green", already: "gray", fail: "pink", unsure: "orange" };

const time = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

// 행동 한 줄씩. 제한 화면은 눈에 띄게. 상세의 주소·댓글은 링크로 만들지 않고 글 그대로 보인다.
export function ActionList({ actions, types, showItem }: { actions: SutoAction[]; types: SutoActionType[]; showItem?: boolean }) {
  return (
    <ol className="divide-y rounded-lg border bg-card">
      {actions.map((a) => {
        const blocked = a.action === "blocked";
        const detail = actionDetail(a.detail, types);
        return (
          <li key={a.id} className={cn("space-y-1 px-3 py-2", blocked && "bg-destructive/10")}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <time dateTime={a.acted_at} className="font-mono text-xs text-muted-foreground">{time.format(new Date(a.acted_at))}</time>
              <span className={cn("font-semibold", blocked && "text-destructive")}>{actionTitle(types, a.action)}</span>
              {!blocked && <Badge variant={RESULT_TONE[a.result]}>{RESULT_LABELS[a.result]}</Badge>}
              <span className="text-xs text-muted-foreground">{platformLabel(a.platform)} · {SOURCE_LABELS[a.source]}</span>
            </div>
            {detail && <p className="text-xs wrap-anywhere">{detail}</p>}
            {showItem && a.item_id !== null && (
              <p className="text-xs text-muted-foreground wrap-anywhere"><span className="font-mono">#{a.item_id}</span> {a.item_title}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// 장부 행을 펼쳤을 때 그 이벤트에서 한 행동(최신이 위)
export function ItemActions({ item }: { item: SutoItem }) {
  const { items, error, done, loadingMore, more } = useActions({ itemId: String(item.id) }, true);
  const { data: summary, error: summaryError } = useActionSummary(true);
  if (error) return <p className="pb-2 text-xs text-destructive">{error}</p>;
  if (!items || !(summary || summaryError)) return <p className="pb-2 text-xs text-muted-foreground">행동 기록을 불러오는 중…</p>;
  return (
    <section aria-label={`${item.title} 행동 기록`} className="space-y-3 pb-2">
      <h3 className="text-sm font-semibold">행동 기록</h3>
      {items.length === 0
        ? <p className="text-xs text-muted-foreground">기록된 행동이 없습니다</p>
        : <ActionList actions={items} types={summary?.types ?? []} />}
      {!done && (
        <button type="button" disabled={loadingMore} onClick={more} className="cursor-pointer text-xs underline">
          {loadingMore ? "불러오는 중…" : "더 보기"}
        </button>
      )}
    </section>
  );
}
