"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";
import { ExternalLink, Pencil, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  costBreakdownLine,
  costScoreReason,
  formatDailyRoundTrip,
  formatHousingLine,
  formatKilometers,
  formatKstShort,
  formatLegMinutes,
  formatMinutes,
  formatScore,
  kakaoMapHref,
  kindLabel,
  legFareLabel,
  legTimeLabel,
  modeLabel,
  tempLegLabel,
} from "../lib/format";
import type { HeldCandidate, ScoreResult, ScoredCandidate, ScoredLeg } from "../lib/score";
import type { Candidate, LegStat } from "../types";
import { ConfidenceBadge } from "./leg-cell";

interface CandidateDetailProps {
  // 순위표에서 고른 후보지(점수를 낸 것 또는 순위 보류)
  scored: ScoredCandidate | HeldCandidate;
  score: ScoreResult;
  onSaveMemo: (candidateId: number, memo: string) => Promise<boolean>;
  // 수정 창을 연다(삭제는 수정 창 안에 있다)
  onEdit: (candidate: Candidate) => void;
}

// 한 줄에 이어 쓰는 항목 사이에 "·"를 넣는다.
function withSeparators(parts: ReactNode[]): ReactNode[] {
  return parts.flatMap((part, index) =>
    index === 0
      ? [part]
      : [
          <span key={`separator-${index}`} className="text-muted-foreground">
            ·
          </span>,
          part,
        ],
  );
}

// 카카오맵 길찾기 화면(새 탭). 서버가 준 주소가 https://map.kakao.com 이 아니면 걸지 않는다(lib/format kakaoMapHref).
function KakaoMapLink({ href }: { href: string | null }) {
  const url = kakaoMapHref(href);
  if (url === null) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-sm text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      카카오맵으로 열기
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  );
}

function LegHeading({ leg }: { leg: ScoredLeg }) {
  return (
    <p className="text-sm font-medium [overflow-wrap:anywhere]">
      {leg.destination.name}
      <span className="ml-1.5 text-xs font-normal text-muted-foreground">{modeLabel(leg.destination.mode)}</span>
    </p>
  );
}

// 목적지별 구간 상세: 통상 시간·비용·경로 요약·표본 수와 신뢰도·범위·"지금 측정" 참고값.
function LegDetail({ leg, onRecordTemp }: { leg: ScoredLeg; onRecordTemp: (text: string) => void }) {
  if (leg.kind === "missing") {
    return (
      <li className="space-y-1">
        <LegHeading leg={leg} />
        <p className="text-sm text-muted-foreground">미측정 — &quot;지금 측정&quot;을 누르면 참고값이 생깁니다</p>
      </li>
    );
  }
  const stat: LegStat | undefined = leg.stat;
  // 자차 구간의 예측. 예측에는 카카오맵 길찾기 주소가 없어서 링크는 비어 있다.
  const prediction = leg.kind === "prediction" ? (stat?.prediction ?? null) : null;
  // 임시값 구간은 임시값의 경로 요약·링크를, 그 밖에는 통상 시간의 것을 쓴다.
  const summary =
    leg.kind === "temp" ? stat?.temp_summary : leg.kind === "prediction" ? (prediction?.summary ?? null) : stat?.summary;
  const landingUrl = leg.kind === "temp" ? stat?.temp_landing_url : stat?.landing_url;
  const tempMinutes = leg.kind === "typical" ? (stat?.temp_minutes ?? null) : null;
  const tempMeasuredAt = stat?.temp_measured_at ?? null;

  const parts: ReactNode[] = [
    <strong key="time">
      {leg.kind === "typical"
        ? `통상 ${formatLegMinutes(leg.minutes, leg.errorMinutes)}`
        : leg.kind === "temp"
          ? tempLegLabel(leg.minutes, tempMeasuredAt)
          : legTimeLabel(leg)}
    </strong>,
  ];
  // 점수에 쓴 구간은 요금이 없어도(비용 0 으로 계산) 칸을 비우지 않고 "요금 미측정"으로 알린다.
  parts.push(
    <span key="fare" className={leg.fareWon === null ? "text-muted-foreground" : undefined}>
      {legFareLabel(leg.fareWon)}
    </span>,
  );
  if (prediction !== null && prediction.distance_m !== null) {
    parts.push(<span key="distance">{formatKilometers(prediction.distance_m)}</span>);
  }
  if (prediction !== null) {
    parts.push(<span key="date">{prediction.measured_date} 기준</span>);
  }
  if (summary !== null && summary !== undefined && summary !== "") {
    parts.push(<span key="summary">{summary}</span>);
  }
  if (leg.kind === "typical") {
    parts.push(
      <span key="samples">
        n={leg.sampleCount} <ConfidenceBadge confidence={leg.confidence} sampleCount={leg.sampleCount} />
      </span>,
    );
    if (stat !== undefined && stat.min_minutes !== null && stat.max_minutes !== null) {
      parts.push(
        <span key="range">
          {formatMinutes(stat.min_minutes)}~{formatMinutes(stat.max_minutes)}분
        </span>,
      );
    }
  }
  const tempText =
    tempMinutes === null
      ? null
      : `지금 측정 ${formatMinutes(tempMinutes)}분${
          tempMeasuredAt === null ? "" : ` (${formatKstShort(tempMeasuredAt)} · 참고)`
        }`;

  return (
    <li className="space-y-1">
      <LegHeading leg={leg} />
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm [overflow-wrap:anywhere]">
        {withSeparators(parts)}
      </p>
      <KakaoMapLink href={landingUrl ?? null} />
      {tempText !== null && (
        <p className="text-xs text-muted-foreground">
          {tempText}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onRecordTemp(`${leg.destination.name} ${tempText}`)}
            className="ml-1 cursor-pointer"
          >
            메모에 기록
          </Button>
        </p>
      )}
    </li>
  );
}

// 점수 구성 내역: 시간·비용·주거 점수와 그 까닭, 월 비용 내역, 한계 초과 감점.
function ScoreBreakdown({ scored, score }: { scored: ScoredCandidate; score: ScoreResult }) {
  const exceeded = scored.legs.filter((leg) => leg.limitExceeded);
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">
        점수 근거 <span className="font-normal text-muted-foreground">· 종합 평점</span>{" "}
        <span className="tabular-nums">{formatScore(scored.overall)}</span>
        {scored.tieWithPrev && (
          <Badge variant="outline" className="ml-1">
            동률
          </Badge>
        )}
      </h3>
      <p className="[overflow-wrap:anywhere]">
        시간 <strong className="tabular-nums">{formatScore(scored.timeScore)}</strong>(하루 왕복{" "}
        {formatDailyRoundTrip(scored.dailyRoundTripMinutes, scored.dailyRoundTripError)}) · 비용{" "}
        <strong className="tabular-nums">{formatScore(scored.costScore)}</strong>(
        {costScoreReason(scored.budgetRatio, score.budgetIsDefault)}) · 주거{" "}
        {scored.homeScore === null ? (
          <>
            <strong>—</strong>(직접 입력 없음 · 가중치에서 제외)
          </>
        ) : (
          <>
            <strong className="tabular-nums">{formatScore(scored.homeScore)}</strong>(직접 입력)
          </>
        )}
      </p>
      <p className="tabular-nums [overflow-wrap:anywhere]">{costBreakdownLine(scored)}</p>
      {exceeded.length > 0 && (
        <p className="flex items-start gap-1 text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">
            한계 초과 감점 −{formatScore(scored.penalty)} ·{" "}
            {exceeded
              .map((leg) => `${leg.destination.name} ${formatMinutes(leg.minutes)}분 > ${leg.destination.max_minutes}분`)
              .join(", ")}
          </span>
        </p>
      )}
    </div>
  );
}

// 후보지 상세: 구간별 시간·비용·경로, 점수 근거, 메모.
export function CandidateDetail({ scored, score, onSaveMemo, onEdit }: CandidateDetailProps) {
  const { candidate, legs } = scored;
  const ranked: ScoredCandidate | null = "overall" in scored ? scored : null;
  const held: HeldCandidate | null = "missing" in scored ? scored : null;
  const headingId = useId();
  const memoId = useId();
  // 메모 초안. null 이면 저장된 메모를 그대로 보여 서버 값이 바뀌면 따라 바뀐다. 사용자가 고치는 중(저장된 값과
  // 다른 글자)일 때만 초안이 저장된 값을 가린다 — 메모는 이 패널에서만 고치므로 다른 곳에서 저장한 값과 어긋나지 않는다.
  const [memoDraft, setMemoDraft] = useState<string | null>(null);
  const [savingMemo, setSavingMemo] = useState(false);
  const [memoError, setMemoError] = useState<string | null>(null);
  const memo = memoDraft ?? candidate.memo;
  const dirty = memoDraft !== null;

  // 저장된 메모와 같아진 초안은 내려놓아 다시 서버 값을 따르게 한다.
  const editMemo = (next: string) => {
    setMemoDraft(next === candidate.memo ? null : next);
    setMemoError(null);
  };
  const recordTemp = (text: string) => editMemo(memo === "" ? text : `${memo}\n${text}`);

  const saveMemo = async () => {
    setSavingMemo(true);
    setMemoError(null);
    const ok = await onSaveMemo(candidate.id, memo);
    setSavingMemo(false);
    if (!ok) {
      setMemoError("메모를 저장하지 못했습니다. 다시 시도하세요");
      return;
    }
    // 저장한 글자 그대로면 초안을 내려놓고 응답 값을 따른다. 저장 중에 더 고쳤으면 초안을 둔다.
    setMemoDraft((prev) => (prev === memo ? null : prev));
  };

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <h2 id={headingId} className="text-base font-semibold [overflow-wrap:anywhere]">
            {candidate.name}
          </h2>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="[overflow-wrap:anywhere]">
              {kindLabel(candidate.kind)} · {formatHousingLine(candidate)}
              {candidate.home_score !== null && ` · 주거 ${formatScore(candidate.home_score)}`}
            </span>
            {held !== null && <Badge variant="outline">순위 보류</Badge>}
          </p>
          {held !== null && (
            <p className="text-xs text-muted-foreground">
              미측정 구간({held.missing.map((destination) => destination.name).join(", ")})이 있어 순위를 내지
              않았습니다. &quot;지금 측정&quot;을 누르면 참고값이 생깁니다.
            </p>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onEdit(candidate)}
          className="cursor-pointer"
        >
          <Pencil /> 수정
        </Button>
      </div>

      <ul className="space-y-3">
        {legs.map((leg) => (
          <LegDetail key={leg.destination.id} leg={leg} onRecordTemp={recordTemp} />
        ))}
      </ul>

      {ranked !== null && <ScoreBreakdown scored={ranked} score={score} />}

      <div className="space-y-1.5">
        <Label htmlFor={memoId}>메모</Label>
        <textarea
          id={memoId}
          value={memo}
          onChange={(e) => editMemo(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="남향, 2024년 준공, 주차 2대 가능…"
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={saveMemo}
          disabled={!dirty || savingMemo}
          className="cursor-pointer"
        >
          {savingMemo ? "저장 중…" : "메모 저장"}
        </Button>
        {memoError !== null && (
          <p role="alert" className="text-sm text-destructive">
            {memoError}
          </p>
        )}
      </div>
    </section>
  );
}
