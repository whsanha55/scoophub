"use client";

import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CandidateLegs } from "../lib/legs";
import type { Destination } from "../types";
import { LegCell } from "./leg-cell";
import { RankingCards } from "./ranking-cards";
import { FOCUS_CLASS, SELECTED_CLASS, hasMeasuringLeg, isSelected } from "./ranking-shared";
import type { RankingViewProps } from "./ranking-shared";

// 후보지 · 목적지 열. 목적지 열은 남은 너비를 나눠 가진다.
function gridStyle(destinationCount: number): CSSProperties {
  return {
    gridTemplateColumns: `minmax(0,1.6fr) repeat(${destinationCount}, minmax(0,1fr))`,
  };
}

interface RowProps {
  row: CandidateLegs;
  style: CSSProperties;
  rowClass: string;
  selected: boolean;
  onSelect: () => void;
}

function CandidateRow({ row, style, rowClass, selected, onSelect }: RowProps) {
  const { candidate, legs } = row;
  return (
    <div role="row" style={style} className={cn(rowClass, selected && SELECTED_CLASS)}>
      <div role="cell" className="min-w-0 space-y-0.5">
        <button
          type="button"
          onClick={onSelect}
          aria-current={selected ? "true" : undefined}
          className={cn(
            "cursor-pointer text-left text-sm font-medium [overflow-wrap:anywhere] hover:underline",
            FOCUS_CLASS,
          )}
        >
          {candidate.name}
        </button>
        {hasMeasuringLeg(legs) && (
          <p>
            <Badge variant="outline" className="border-dashed text-muted-foreground">
              측정 중
            </Badge>
          </p>
        )}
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
function RankingRows({ rows, destinations, selectedCandidateId, onSelect }: RankingViewProps) {
  const style = gridStyle(destinations.length);
  const rowClass = "grid items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 last:border-b-0";
  return (
    <div role="table" aria-label="후보지 표" className="hidden @4xl:block">
      <div
        role="row"
        style={style}
        className="grid gap-x-3 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground"
      >
        <div role="columnheader" className="min-w-0">
          후보지
        </div>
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
      {rows.map((row) => (
        <CandidateRow
          key={row.candidate.id}
          row={row}
          style={style}
          rowClass={rowClass}
          selected={isSelected(selectedCandidateId, row.candidate.id)}
          onSelect={() => onSelect(row.candidate.id)}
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

// 후보지 × 켜진 목적지 표. 줄은 후보지 순서(서버 순서) 그대로다.
export function RankingTable({ onAddCandidate, refreshingStats, ...view }: RankingTableProps) {
  return (
    <section aria-label="후보지 표" className="@container space-y-3">
      {refreshingStats && (
        <p role="status" className="text-xs text-muted-foreground">
          측정 갱신 중… 잠시 뒤 표에 반영됩니다
        </p>
      )}
      {view.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          후보지가 없습니다. 후보지를 추가하면 저장된 통상 시간이 바로 표에 나옵니다.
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
