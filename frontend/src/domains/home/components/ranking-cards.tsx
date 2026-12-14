"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  formatDailyRoundTrip,
  formatHousingLine,
  formatScore,
  formatWan,
  kindLabel,
} from "../lib/format";
import type { ScoredLeg } from "../lib/score";
import { LegCell } from "./leg-cell";
import { FOCUS_CLASS, SELECTED_CLASS, hasMeasuringLeg, isSelected } from "./ranking-shared";
import type { RankingViewProps } from "./ranking-shared";

const CARD_CLASS =
  "block w-full cursor-pointer rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted/50";

// 카드 안의 구간 목록: 목적지 이름과 구간 칸을 두 열로 놓는다.
function LegList({ legs }: { legs: ScoredLeg[] }) {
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
export function RankingCards({ score, selectedCandidateId, onSelect }: RankingViewProps) {
  return (
    <ul className="space-y-2 @4xl:hidden" aria-label="후보지 순위표">
      {score.ranked.map((candidate, index) => {
        const { candidate: info, legs } = candidate;
        const selected = isSelected(selectedCandidateId, info.id);
        return (
          <li key={info.id}>
            <button
              type="button"
              onClick={() => onSelect(info.id)}
              aria-current={selected ? "true" : undefined}
              className={cn(CARD_CLASS, FOCUS_CLASS, selected && SELECTED_CLASS)}
            >
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-xs text-muted-foreground">{index + 1}위</span>
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{info.name}</span>
                <span className="ml-auto text-sm font-semibold tabular-nums">
                  {formatScore(candidate.overall)}
                </span>
              </span>
              {(candidate.tieWithPrev || hasMeasuringLeg(legs)) && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {candidate.tieWithPrev && <Badge variant="outline">동률</Badge>}
                  {hasMeasuringLeg(legs) && (
                    <Badge variant="outline" className="border-dashed text-muted-foreground">
                      측정 중
                    </Badge>
                  )}
                </span>
              )}
              <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {kindLabel(info.kind)} · {formatHousingLine(info)}
              </span>
              <span className="block text-xs">
                월 총비용 <span className="tabular-nums">{formatWan(candidate.totalWan)}</span> · 하루 왕복{" "}
                <span className="tabular-nums">
                  {formatDailyRoundTrip(candidate.dailyRoundTripMinutes, candidate.dailyRoundTripError)}
                </span>
              </span>
              <LegList legs={legs} />
            </button>
          </li>
        );
      })}
      {score.held.map((held) => {
        const selected = isSelected(selectedCandidateId, held.candidate.id);
        return (
          <li key={held.candidate.id}>
            <button
              type="button"
              onClick={() => onSelect(held.candidate.id)}
              aria-current={selected ? "true" : undefined}
              className={cn(CARD_CLASS, FOCUS_CLASS, selected && SELECTED_CLASS)}
            >
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{held.candidate.name}</span>
                <span className="ml-auto">
                  <Badge variant="outline">순위 보류</Badge>
                </span>
              </span>
              <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {kindLabel(held.candidate.kind)} · {formatHousingLine(held.candidate)}
              </span>
              <LegList legs={held.legs} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
