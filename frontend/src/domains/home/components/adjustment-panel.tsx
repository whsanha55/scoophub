"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_FUEL_EFFICIENCY,
  DEFAULT_FUEL_PRICE,
  numberFieldText,
  parseFuelEfficiency,
  parseFuelPrice,
} from "../lib/adjust";
import type { AdjustmentValues, NumberDraft } from "../lib/adjust";

interface AdjustmentPanelProps {
  values: AdjustmentValues;
  saving: boolean;
  error: string | null;
  onChange: (patch: Partial<AdjustmentValues>) => void;
}

interface NumberFieldProps {
  label: string;
  value: number | null;
  unit: string;
  placeholder: string;
  invalidMessage: string;
  parse: (text: string) => number | null | undefined;
  // 비우면 값 없음(null)으로 올라 저장된 값을 지운다
  onChange: (value: number | null) => void;
}

// 숫자 입력 칸. 입력 중인 글자는 칸이 갖고 있고(중간 글자 "4." 도 허용), 값이 정해질 때만 위에 알린다.
// 서버 응답은 value 로 오는데, 보낸 값 그대로면 입력 중인 글자를 건드리지 않아 저장 중에도 포커스·캐럿이 유지된다.
// 서버가 다른 값을 돌려주면 글자를 내려놓고 저장된 값을 보여 준다(lib/adjust numberFieldText).
function NumberField({ label, value, unit, placeholder, invalidMessage, parse, onChange }: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<NumberDraft | null>(null);
  const { text, invalid } = numberFieldText(draft, value, parse);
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
            setDraft({ text: next, value: parsed !== undefined && parsed !== null ? parsed : value });
            if (parsed !== undefined) onChange(parsed);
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

// 자차 기준: 연비·유류비. 바꾸면 잠시 뒤 노트에 저장되고 서버가 자차 구간 비용에 쓴다. 비우면 기본값으로 돌아간다.
export function AdjustmentPanel({ values, saving, error, onChange }: AdjustmentPanelProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={headingId} className="text-sm font-medium">
          자차 기준
        </h2>
        <span role="status" className="text-xs text-muted-foreground">
          {saving ? "저장 중…" : ""}
        </span>
      </div>
      <div className="grid grid-cols-2 items-end gap-x-6 gap-y-3">
        <NumberField
          label="연비"
          value={values.fuelEfficiency}
          unit="km/L"
          placeholder={String(DEFAULT_FUEL_EFFICIENCY)}
          invalidMessage="연비는 0보다 큰 숫자(km/L)로 입력하거나 비워 두세요"
          parse={parseFuelEfficiency}
          onChange={(fuelEfficiency) => onChange({ fuelEfficiency })}
        />
        <NumberField
          label="유류비"
          value={values.fuelPrice}
          unit="원/L"
          placeholder={String(DEFAULT_FUEL_PRICE)}
          invalidMessage="유류비는 양의 정수(원/L)로 입력하거나 비워 두세요"
          parse={parseFuelPrice}
          onChange={(fuelPrice) => onChange({ fuelPrice })}
        />
      </div>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
        자차 구간 비용(유류비 + 통행료)에 쓰인다. 비워 두면 기본값(연비 {DEFAULT_FUEL_EFFICIENCY}km/L · 유류비{" "}
        {DEFAULT_FUEL_PRICE.toLocaleString("ko-KR")}원/L)이다.
      </p>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
