"use client";

import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatDailyRoundTrip,
  formatHousingLine,
  formatScore,
  formatWan,
  kindLabel,
} from "../lib/format";
import type { ScoredCandidate, ScoredLeg } from "../lib/score";
import type { Candidate, Destination } from "../types";
import { LegCell } from "./leg-cell";
import { RankingCards } from "./ranking-cards";
import { FOCUS_CLASS, SELECTED_CLASS, hasMeasuringLeg, isSelected } from "./ranking-shared";
import type { RankingViewProps } from "./ranking-shared";

const HEADERS = ["순위", "후보지", "평점", "월 총비용", "하루 왕복"];

// 순위 · 후보지 · 평점 · 월 총비용 · 하루 왕복 · 목적지 열. 목적지 열은 남은 너비를 나눠 가진다.
// 줄마다 따로 그리드를 세우므로 평점 열은 고정 너비(3.5rem)다 — 내용만큼 넓히면(auto) 표시가 있는 줄만 열이 밀려
// 열이 어긋난다. 그래서 동률·측정 중·순위 보류 표시는 평점 칸이 아니라 넓은 후보지 칸에 둔다.
function gridStyle(destinationCount: number): CSSProperties {
  return {
    gridTemplateColumns: `2.5rem minmax(0,1.6fr) 3.5rem 4.5rem 5.5rem repeat(${destinationCount}, minmax(0,1fr))`,
  };
}

function NameButton({ name, selected, onSelect }: { name: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "cursor-pointer text-left text-sm font-medium [overflow-wrap:anywhere] hover:underline",
        FOCUS_CLASS,
      )}
    >
      {name}
    </button>
  );
}

interface RowProps {
  style: CSSProperties;
  rowClass: string;
  selected: boolean;
  onSelect: () => void;
}

function RankedRow({
  candidate,
  rank,
  style,
  rowClass,
  selected,
  onSelect,
}: RowProps & { candidate: ScoredCandidate; rank: number }) {
  return (
    <div role="row" style={style} className={cn(rowClass, selected && SELECTED_CLASS)}>
      <div role="cell" className="text-sm text-muted-foreground">
        {rank}
      </div>
      <div role="cell" className="min-w-0 space-y-0.5">
        <NameButton name={candidate.candidate.name} selected={selected} onSelect={onSelect} />
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {kindLabel(candidate.candidate.kind)} · {formatHousingLine(candidate.candidate)}
        </p>
        {(candidate.tieWithPrev || hasMeasuringLeg(candidate.legs)) && (
          <p className="flex flex-wrap gap-1">
            {candidate.tieWithPrev && <Badge variant="outline">동률</Badge>}
            {hasMeasuringLeg(candidate.legs) && (
              <Badge variant="outline" className="border-dashed text-muted-foreground">
                측정 중
              </Badge>
            )}
          </p>
        )}
      </div>
      <div role="cell" className="text-sm font-semibold tabular-nums">
        {formatScore(candidate.overall)}
      </div>
      <div role="cell" className="text-sm tabular-nums">
        {formatWan(candidate.totalWan)}
      </div>
      <div role="cell" className="text-sm tabular-nums">
        {formatDailyRoundTrip(candidate.dailyRoundTripMinutes, candidate.dailyRoundTripError)}
      </div>
      {candidate.legs.map((leg) => (
        <div key={leg.destination.id} role="cell" className="min-w-0">
          <LegCell leg={leg} />
        </div>
      ))}
    </div>
  );
}

// 순위 보류 후보: 점수 없이 표시하고, 비어 있는 구간은 "미측정"으로 보인다.
function HeldRow({
  candidate,
  legs,
  style,
  rowClass,
  selected,
  onSelect,
}: RowProps & { candidate: Candidate; legs: ScoredLeg[] }) {
  return (
    <div role="row" style={style} className={cn(rowClass, selected && SELECTED_CLASS)}>
      <div role="cell" className="text-sm text-muted-foreground">
        보류
      </div>
      <div role="cell" className="min-w-0 space-y-0.5">
        <NameButton name={candidate.name} selected={selected} onSelect={onSelect} />
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {kindLabel(candidate.kind)} · {formatHousingLine(candidate)}
        </p>
        <p>
          <Badge variant="outline">순위 보류</Badge>
        </p>
      </div>
      <div role="cell" className="text-sm text-muted-foreground">
        —
      </div>
      <div role="cell" className="text-sm text-muted-foreground">
        —
      </div>
      {legs.map((leg) => (
        <div key={leg.destination.id} role="cell" className="min-w-0">
          <LegCell leg={leg} />
        </div>
      ))}
    </div>
  );
}

// 넓은 화면: 표 모양. 목적지 열이 남은 너비를 나눠 가로 스크롤이 생기지 않는다.
function RankingRows({ score, destinations, selectedCandidateId, onSelect }: RankingViewProps) {
  const style = gridStyle(destinations.length);
  const rowClass = "grid items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 last:border-b-0";
  return (
    <div role="table" aria-label="후보지 순위표" className="hidden @4xl:block">
      <div
        role="row"
        style={style}
        className="grid gap-x-3 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground"
      >
        {HEADERS.map((header) => (
          <div key={header} role="columnheader" className="min-w-0">
            {header}
          </div>
        ))}
        {destinations.map((destination: Destination) => (
          <div
            key={destination.id}
            role="columnheader"
            className="min-w-0 [overflow-wrap:anywhere]"
            title={destination.place_name || undefined}
          >
            {destination.name}
          </div>
        ))}
      </div>
      {score.ranked.map((candidate, index) => (
        <RankedRow
          key={candidate.candidate.id}
          candidate={candidate}
          rank={index + 1}
          style={style}
          rowClass={rowClass}
          selected={isSelected(selectedCandidateId, candidate.candidate.id)}
          onSelect={() => onSelect(candidate.candidate.id)}
        />
      ))}
      {score.held.map((held) => (
        <HeldRow
          key={held.candidate.id}
          candidate={held.candidate}
          legs={held.legs}
          style={style}
          rowClass={rowClass}
          selected={isSelected(selectedCandidateId, held.candidate.id)}
          onSelect={() => onSelect(held.candidate.id)}
        />
      ))}
    </div>
  );
}

interface RankingTableProps extends RankingViewProps {
  onAddCandidate: () => void;
  // 응답 뒤에 서버가 다시 잰 구간 값을 아직 읽지 않았다(3초·10초 뒤 다시 읽는다)
  refreshingStats: boolean;
}

// 순위표. 순위 보류 후보는 점수 없이 맨 아래에 둔다.
export function RankingTable({ onAddCandidate, refreshingStats, ...view }: RankingTableProps) {
  const empty = view.score.ranked.length === 0 && view.score.held.length === 0;
  return (
    <section aria-label="순위표" className="@container space-y-3">
      {refreshingStats && (
        <p role="status" className="text-xs text-muted-foreground">
          측정 갱신 중… 잠시 뒤 순위표에 반영됩니다
        </p>
      )}
      {empty ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          후보지가 없습니다. 후보지를 추가하면 저장된 통상 시간으로 바로 순위가 나옵니다.
        </p>
      ) : (
        <>
          <RankingRows {...view} />
          <RankingCards {...view} />
        </>
      )}
      <Button variant="outline" onClick={onAddCandidate} className="cursor-pointer">
        <Plus /> 후보지
      </Button>
    </section>
  );
}
