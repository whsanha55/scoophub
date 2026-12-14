"use client";

import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { confidenceLabel, legTimeLabel, legWarnings } from "../lib/format";
import type { ScoredLeg } from "../lib/score";
import type { Confidence } from "../types";

interface ConfidenceBadgeProps {
  confidence: Confidence | null;
  sampleCount: number;
}

// 측정 신뢰도 배지: 안정 · 보통 · 측정 중.
export function ConfidenceBadge({ confidence, sampleCount }: ConfidenceBadgeProps) {
  const label = confidenceLabel(confidence, sampleCount);
  if (label === "안정") return <Badge variant="secondary">{label}</Badge>;
  if (label === "측정 중") {
    return (
      <Badge variant="outline" className="border-dashed text-muted-foreground">
        {label}
      </Badge>
    );
  }
  return <Badge variant="outline">{label}</Badge>;
}

// 순위표의 구간 칸: 시간(± 오차)·주의 표시·표본 수와 신뢰도.
// 내용을 모두 span 으로 그려 카드(버튼) 안에도 그대로 넣을 수 있게 한다.
export function LegCell({ leg }: { leg: ScoredLeg }) {
  if (leg.kind === "missing") {
    return <span className="text-sm text-muted-foreground">{legTimeLabel(leg)}</span>;
  }
  const warnings = legWarnings(leg);
  return (
    <span className="block space-y-1 text-sm">
      <span className="font-medium tabular-nums">{legTimeLabel(leg)}</span>
      {warnings.map((warning) => (
        <span key={warning} className="flex items-start gap-1 text-xs text-destructive">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          <span>{warning}</span>
        </span>
      ))}
      {leg.kind === "typical" && (
        <span className="block text-xs text-muted-foreground">
          n={leg.sampleCount} <ConfidenceBadge confidence={leg.confidence} sampleCount={leg.sampleCount} />
        </span>
      )}
    </span>
  );
}
