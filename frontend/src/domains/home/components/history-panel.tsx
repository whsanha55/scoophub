"use client";

import { ChevronDown, History } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatKstShort } from "../lib/format";
import type { HistoryEntry } from "../lib/history";

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onRestore: (entry: HistoryEntry) => void;
}

// 이름 몇 개만 "집 A, 집 B 외 1".
function namesPreview(points: { name: string }[]): string {
  const shown = points.slice(0, 2).map((point) => point.name);
  const rest = points.length - shown.length;
  return `${shown.join(", ")}${rest > 0 ? ` 외 ${rest}` : ""}`;
}

// 입력 이력(이 브라우저에만 저장). 고르면 핀·목적지·조건을 입력칸에 되살린다 — 시간표는 버튼을 눌러 다시 계산한다.
export function HistoryPanel({ entries, onRestore }: HistoryPanelProps) {
  return (
    <Collapsible className="rounded-xl border border-border">
      <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <History className="size-4" aria-hidden="true" />
        입력 이력 <span className="text-muted-foreground">{entries.length}건</span>
        <ChevronDown
          className="ml-auto size-4 transition-transform group-data-[panel-open]:rotate-180"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 px-4 pb-4">
        <p className="text-xs text-muted-foreground">
          &quot;이동 시간 계산&quot;을 누를 때마다 입력과 조건이 이 브라우저에 쌓여요(최근 30건). 고르면 입력칸에 되살리고, 시간표는
          버튼을 다시 눌러 계산해요.
        </p>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">아직 이력이 없어요.</p>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((entry, index) => (
              <li key={`${entry.savedAt}-${index}`}>
                <button
                  type="button"
                  onClick={() => onRestore(entry)}
                  className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-md px-2 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="text-sm">
                    <span className="font-medium tabular-nums">{formatKstShort(entry.savedAt)}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · 핀 {entry.pins.length} · 목적지 {entry.destinations.length}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {namesPreview(entry.pins)} → {namesPreview(entry.destinations)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
