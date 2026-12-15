"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Leg } from "../lib/legs";
import { LegCell } from "./leg-cell";
import { FOCUS_CLASS, SELECTED_CLASS, hasMeasuringLeg, isSelected } from "./ranking-shared";
import type { RankingViewProps } from "./ranking-shared";

const CARD_CLASS =
  "block w-full cursor-pointer rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted/50";

// 카드 안의 구간 목록: 목적지 이름과 구간 칸을 두 열로 놓는다.
function LegList({ legs }: { legs: Leg[] }) {
  return (
    <span className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
      {legs.map((leg) => (
        <span key={leg.destination.id} className="block min-w-0">
          <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {leg.destination.name}
          </span>
          <LegCell leg={leg} />
        </span>
      ))}
    </span>
  );
}

// 좁은 화면: 후보지 카드 세로 나열.
export function RankingCards({ rows, selectedCandidateId, onSelect }: RankingViewProps) {
  return (
    <ul className="space-y-2 @4xl:hidden" aria-label="후보지 표">
      {rows.map(({ candidate, legs }) => {
        const selected = isSelected(selectedCandidateId, candidate.id);
        return (
          <li key={candidate.id}>
            <button
              type="button"
              onClick={() => onSelect(candidate.id)}
              aria-current={selected ? "true" : undefined}
              className={cn(CARD_CLASS, FOCUS_CLASS, selected && SELECTED_CLASS)}
            >
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{candidate.name}</span>
                {hasMeasuringLeg(legs) && (
                  <span className="ml-auto">
                    <Badge variant="outline" className="border-dashed text-muted-foreground">
                      측정 중
                    </Badge>
                  </span>
                )}
              </span>
              <LegList legs={legs} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
