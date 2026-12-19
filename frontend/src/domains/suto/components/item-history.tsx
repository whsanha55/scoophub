"use client";

import { cn } from "@/lib/utils";
import { useItemHistory } from "../hooks/use-suto";
import { historyStart, historyTime, historyView } from "../lib/history";
import type { SutoItem } from "../types";

const WHO = { auto: "자동화", owner: "오너" } as const;

// 자동화는 테두리 점, 오너는 채운 점
function Dot({ owner, last }: { owner?: boolean; last?: boolean }) {
  return (
    <div className="flex flex-col items-center" aria-hidden="true">
      <span className={cn("mt-1 size-2.5 rounded-full border-2", last ? "border-border bg-border" : owner ? "border-foreground bg-foreground" : "border-muted-foreground bg-background")} />
      {!last && <span className="w-px flex-1 bg-border" />}
    </div>
  );
}

// 장부 행을 펼쳤을 때의 변경 이력 타임라인(최신이 위). 맨 아래는 처음 수집·DB로 옮김
export function ItemHistory({ item }: { item: SutoItem }) {
  const { data, error } = useItemHistory(item.id);
  if (error) return <p className="text-xs text-destructive">{error}</p>;
  if (!data) return <p className="text-xs text-muted-foreground">이력을 불러오는 중…</p>;
  const { shown, ledOnly } = historyView(data);
  const owner = shown.filter(({ e }) => e.by === "owner").length;

  return (
    <section aria-label={`${item.title} 변경 이력`} className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">변경 이력</h3>
        <span className="text-xs text-muted-foreground">
          {shown.length}건 · 자동화 {shown.length - owner} · 오너 {owner}{ledOnly > 0 && ` · 자동화 기록 갱신 ${ledOnly}회는 접음`}
        </span>
      </div>
      <ol className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-2.5 md:grid-cols-[88px_12px_minmax(0,1fr)]">
        {shown.map(({ e, changes }, i) => (
          <li key={i} className="contents">
            <span className="font-mono text-xs text-muted-foreground max-md:hidden">{historyTime(e.changed_at)}</span>
            <Dot owner={e.by === "owner"} />
            <div className="pb-4">
              <p className="text-xs">
                <span className="font-mono text-muted-foreground md:hidden">{historyTime(e.changed_at)} · </span>
                <span className="font-semibold">{WHO[e.by]}</span>
              </p>
              {changes.map((c) => (
                <div key={c.label}>
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[13px]">
                    <span className="w-[72px] shrink-0 text-xs text-muted-foreground">{c.label}</span>
                    <span className="text-muted-foreground line-through">{c.before}</span>
                    <span className="text-muted-foreground" aria-hidden="true">→</span>
                    {c.after && <span className="font-semibold">{c.after}</span>}
                  </p>
                  {c.long && (
                    <p className="mt-1 line-clamp-2 rounded-md border bg-background px-2 py-1.5 text-xs md:ml-[78px]" title={c.long}>{c.long}</p>
                  )}
                </div>
              ))}
            </div>
          </li>
        ))}
        <li className="contents">
          <span className="font-mono text-xs text-muted-foreground max-md:hidden">{historyTime(item.first_seen_at)}</span>
          <Dot last />
          <p className="pb-1 text-xs text-muted-foreground">
            <span className="font-mono md:hidden">{historyTime(item.first_seen_at)} · </span>
            {historyStart(item)}
          </p>
        </li>
      </ol>
    </section>
  );
}
