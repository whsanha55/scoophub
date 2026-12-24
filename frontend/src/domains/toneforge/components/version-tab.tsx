"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TONE_DOT } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useVersions } from "../hooks/use-toneforge";
import type { ToneforgeSituation, ToneforgeVersion } from "../types";
import { SituationChips } from "./situation-chips";

export function VersionTab({ situations }: { situations: ToneforgeSituation[] }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const situationId = selectedId ?? situations[0]?.id;
  if (situationId === undefined) return null;

  return (
    <div className="space-y-4">
      <SituationChips
        options={situations.map((s) => ({ value: s.id, label: s.name }))}
        value={situationId}
        onChange={setSelectedId}
      />
      <VersionList situationId={situationId} />
    </div>
  );
}

function VersionList({ situationId }: { situationId: number }) {
  const { versions, error } = useVersions(situationId);
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!versions) return <Skeleton className="h-48 rounded-xl" />;
  // 최신부터 온다. 첫째가 지금 버전
  return versions.map((v, i) => <VersionCard key={v.id} version={v} current={i === 0} />);
}

function VersionCard({ version: v, current }: { version: ToneforgeVersion; current: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="items-start gap-3 px-4 sm:px-5">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          v{v.version_no}
          {current && <Badge variant="blue">지금 버전</Badge>}
        </h2>
        <span className="text-muted-foreground">
          카드 {v.answered_count}장 · 직접 입력 {v.custom_count} · 전부 별로 {v.rejected_count}
        </span>
      </div>
      {v.change_note && <p className="text-base break-words whitespace-pre-wrap">{v.change_note}</p>}
      <div className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 text-base sm:grid-cols-[auto_1fr_auto]">
        <span>고른 비율</span>
        <div aria-hidden className="h-5 overflow-hidden rounded-md bg-muted max-sm:order-last max-sm:col-span-2">
          <div className={cn("h-full", TONE_DOT.orange)} style={{ width: `${v.picked_percent}%` }} />
        </div>
        <span className="font-semibold tabular-nums">
          {v.picked_percent}% <span className="text-sm font-normal text-muted-foreground">{v.picked_count}/{v.candidate_count}</span>
        </span>
      </div>
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)} className="h-11 cursor-pointer px-4">
        {open ? "말투 닫기" : "말투 보기"}
      </Button>
      {open && <div className="w-full rounded-lg bg-muted p-3.5 text-base leading-relaxed break-words whitespace-pre-wrap">{v.body}</div>}
    </Card>
  );
}
