"use client";

import { Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMeasureResult } from "../lib/format";
import type { MeasureFailure, MeasureNowResult, NoteDetail } from "../types";

interface WorkspaceHeaderProps {
  note: NoteDetail;
  measuring: boolean;
  measureResult: MeasureNowResult | null;
  onMeasure: () => void;
}

// 노트 제목·표본 안내·"지금 측정" 버튼과 그 결과.
export function WorkspaceHeader({ note, measuring, measureResult, onMeasure }: WorkspaceHeaderProps) {
  const legLabel = (failure: MeasureFailure): string => {
    const candidate = note.candidates.find((c) => c.id === failure.candidate_id)?.name;
    const destination = note.destinations.find((d) => d.id === failure.destination_id)?.name;
    return `${candidate ?? `후보지 ${failure.candidate_id}`} → ${destination ?? `목적지 ${failure.destination_id}`}`;
  };

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64 space-y-1">
        <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{note.title}</h2>
        <p className="text-sm text-muted-foreground">
          평일 출근 슬롯 07:30·08:00·08:30·09:00 자동 측정 · 최근 30일
        </p>
        {measureResult !== null && (
          <div role="status" className="space-y-0.5 text-sm">
            <p>{formatMeasureResult(measureResult)}</p>
            {measureResult.failed.map((failure, index) => (
              <p key={`${failure.candidate_id}:${failure.destination_id}:${index}`} className="text-xs text-destructive">
                {legLabel(failure)}: {failure.reason}
              </p>
            ))}
          </div>
        )}
      </div>
      <Button onClick={onMeasure} disabled={measuring} className="cursor-pointer">
        <Radar className={measuring ? "animate-spin" : undefined} aria-hidden="true" />
        {measuring ? "측정 중…" : "지금 측정"}
      </Button>
    </div>
  );
}
