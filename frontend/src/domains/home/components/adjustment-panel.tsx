"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CONVERSION_RATE_MAX,
  WEIGHT_MAX,
  WEIGHT_MIN,
  WEIGHT_STEP,
  numberFieldText,
  parseBudgetWan,
  parseConversionRate,
} from "../lib/adjust";
import type { AdjustmentValues, NumberDraft } from "../lib/adjust";
import { budgetLabel } from "../lib/format";
import type { ScoreResult } from "../lib/score";

interface AdjustmentPanelProps {
  values: AdjustmentValues;
  score: ScoreResult | null;
  saving: boolean;
  error: string | null;
  // 노트에 저장된 예산이 없는가. 저장된 예산은 비울 수 없다(서버가 PATCH 의 null 을 변경 없음으로 받는다).
  canClearBudget: boolean;
  onChange: (patch: Partial<AdjustmentValues>) => void;
}

// 평점 가중치 슬라이더(0~1, 0.1 단위). 세 가중치의 합이 1일 필요는 없다(점수가 쓴 가중치 합으로 나눈다).
function WeightSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="justify-between">
        <span>{label}</span>
        <span className="text-xs font-normal tabular-nums text-muted-foreground">{value.toFixed(1)}</span>
      </Label>
      <input
        id={id}
        type="range"
        min={WEIGHT_MIN}
        max={WEIGHT_MAX}
        step={WEIGHT_STEP}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-primary"
      />
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number | null;
  unit: string;
  placeholder: string;
  invalidMessage: string;
  parse: (text: string) => number | null | undefined;
  // 비워도 되는 칸인가. 저장된 예산은 서버가 지우지 못하니(PATCH 의 null 은 변경 없음) 비우지 못한다.
  allowEmpty: boolean;
  onChange: (value: number | null) => void;
}

// 숫자 입력 칸. 입력 중인 글자는 칸이 갖고 있고(중간 글자 "4." 도 허용), 값이 정해질 때만 위에 알린다.
// 서버 응답은 value 로 오는데, 보낸 값 그대로면 입력 중인 글자를 건드리지 않아 저장 중에도 포커스·캐럿이 유지된다.
// 서버가 다른 값을 돌려주면(예: null 로 보낸 예산을 "변경 없음"으로 받으면) 글자를 내려놓고 저장된 값을 보여 준다(lib/adjust numberFieldText).
function NumberField({
  label,
  value,
  unit,
  placeholder,
  invalidMessage,
  parse,
  allowEmpty,
  onChange,
}: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<NumberDraft | null>(null);
  const { text, invalid } = numberFieldText(draft, value, parse, allowEmpty);
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(e) => {
            const next = e.target.value;
            const parsed = parse(next);
            // 비우면 안 되는 칸을 비운 글자는 무효로 두고 값으로 올리지 않는다
            const accepted = parsed !== undefined && (parsed !== null || allowEmpty);
            setDraft({ text: next, value: accepted && parsed !== null ? parsed : value });
            if (accepted) onChange(parsed);
          }}
          onBlur={() => setDraft(null)}
          className="w-24 min-w-0"
        />
        <span className="shrink-0 text-sm text-muted-foreground">{unit}</span>
      </div>
      {invalid && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {invalidMessage}
        </p>
      )}
    </div>
  );
}

// 예산을 안 넣으면 비용 점수가 최저가 기준의 상대값이 되므로 기준을 알려 주고 예산 입력을 권한다.
function BudgetHint({ score }: { score: ScoreResult | null }) {
  if (score === null || score.budgetWan === null) return null;
  return (
    <p className="text-xs text-muted-foreground">
      비용 점수 기준: {budgetLabel(score)}
      {score.budgetIsDefault && " — 예산을 넣으면 후보지를 더해도 비용 점수 기준이 흔들리지 않습니다"}
    </p>
  );
}

// 평점 기준 조정: 가중치·예산·전환율. 바꾸면 바로 재점수되고 잠시 뒤 노트에 저장된다.
export function AdjustmentPanel({ values, score, saving, error, canClearBudget, onChange }: AdjustmentPanelProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="@container space-y-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={headingId} className="text-sm font-medium">
          평점 기준
        </h2>
        <span role="status" className="text-xs text-muted-foreground">
          {saving ? "저장 중…" : ""}
        </span>
      </div>
      <div className="grid grid-cols-2 items-end gap-x-6 gap-y-3 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
        <WeightSlider
          label="시간 가중치"
          value={values.weightTime}
          onChange={(weightTime) => onChange({ weightTime })}
        />
        <WeightSlider
          label="비용 가중치"
          value={values.weightCost}
          onChange={(weightCost) => onChange({ weightCost })}
        />
        <WeightSlider
          label="주거 가중치"
          value={values.weightHome}
          onChange={(weightHome) => onChange({ weightHome })}
        />
        <NumberField
          label="예산"
          value={values.budgetMonthlyWan}
          unit="만원"
          placeholder="예: 150"
          invalidMessage={
            canClearBudget
              ? "예산은 1 이상의 정수(만원)로 입력하거나 비워 두세요"
              : "저장된 예산은 비울 수 없습니다 — 1 이상의 정수(만원)로 입력하세요"
          }
          parse={parseBudgetWan}
          allowEmpty={canClearBudget}
          onChange={(budgetMonthlyWan) => onChange({ budgetMonthlyWan })}
        />
        <NumberField
          label="전환율"
          value={values.conversionRate}
          unit="%"
          placeholder="4.5"
          invalidMessage={`전환율은 0~${CONVERSION_RATE_MAX} 사이의 숫자(연 %)로 입력하세요`}
          parse={parseConversionRate}
          allowEmpty={false}
          onChange={(conversionRate) => {
            if (conversionRate !== null) onChange({ conversionRate });
          }}
        />
      </div>
      <BudgetHint score={score} />
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
