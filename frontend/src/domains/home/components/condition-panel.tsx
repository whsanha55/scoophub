"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatAggregateMinutes } from "../lib/format";
import { AXIS_LABELS, SORT_LABELS, rankItems } from "../lib/timetable";
import type { Conditions, RankAxis, SortKey } from "../lib/timetable";
import type { Timetable, TimetableRequest } from "../types";

const AXIS_OPTIONS: { value: RankAxis; label: string }[] = (["pins", "destinations"] as const).map((axis) => ({
  value: axis,
  label: AXIS_LABELS[axis].ranked,
}));

const SORT_KEYS: SortKey[] = ["max", "avg", "sum", "diff"];

// 특정 대상을 고르지 않았을 때의 Select 값.
const NO_TARGET = "none";

// 빈칸은 null(조건 없음), 0 이상의 숫자만 받는다.
function parseLimit(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

interface LimitFieldProps {
  label: string;
  unit: string;
  value: number | null;
  onChange: (value: number | null) => void;
}

function LimitField({ label, unit, value, onChange }: LimitFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          value={value ?? ""}
          onChange={(e) => onChange(parseLimit(e.target.value))}
          placeholder="없음"
          className="w-24"
        />
        <span className="text-sm text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

function ToggleGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={option.value === value ? "default" : "outline"}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="cursor-pointer"
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

interface ConditionPanelProps {
  conditions: Conditions;
  onChange: (conditions: Conditions) => void;
  // 시간표를 부를 때의 요청 — 이름은 여기서 읽는다(응답은 index 순서만 맞춘다)
  request: TimetableRequest;
  timetable: Timetable;
}

// 조건: 순위 축, 거르기 4가지, 정렬 기준. 바꾸면 받은 시간표로 바로 다시 계산한다(API 를 다시 부르지 않는다).
export function ConditionPanel({ conditions, onChange, request, timetable }: ConditionPanelProps) {
  const items = conditions.axis === "pins" ? request.pins : request.destinations;
  // 특정 대상은 반대쪽 축의 항목이다(핀 순위면 목적지들).
  const others = conditions.axis === "pins" ? request.destinations : request.pins;
  // AXIS_LABELS[축].other 는 이미 "그 축의 반대쪽"이라 다시 축을 뒤집지 않는다(핀 순위 → 목적지).
  const otherLabel = AXIS_LABELS[conditions.axis].other;
  const ranked = rankItems(timetable, conditions);
  const passing = ranked.filter((item) => item.passes).length;
  const set = (patch: Partial<Conditions>) => onChange({ ...conditions, ...patch });
  const targetLabelId = useId();

  return (
    <section aria-label="조건과 순위" className="space-y-4 rounded-xl border border-border p-4">
      <div className="space-y-2">
        <h2 className="text-sm font-medium">조건</h2>
        <ToggleGroup
          label="순위 축"
          options={AXIS_OPTIONS}
          value={conditions.axis}
          // 축이 바뀌면 특정 대상(다른 축의 항목)도 다른 목록을 가리키게 되니 비운다.
          onChange={(axis) => set({ axis, targetIndex: null })}
        />
        <p className="text-xs text-muted-foreground">
          {conditions.axis === "pins" ? "핀마다 목적지들까지의 시간을 비교해요." : "목적지마다 핀들에서의 시간을 비교해요."}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <LimitField label="모두 N분 이내" unit="분" value={conditions.allWithin} onChange={(allWithin) => set({ allWithin })} />
        <div role="group" aria-labelledby={targetLabelId} className="space-y-1">
          <span id={targetLabelId} className="block text-sm font-medium">
            특정 {otherLabel} N분 이내
          </span>
          <div className="flex items-center gap-1.5">
            <Select
              value={conditions.targetIndex === null ? NO_TARGET : String(conditions.targetIndex)}
              onValueChange={(value) => set({ targetIndex: value === null || value === NO_TARGET ? null : Number(value) })}
            >
              <SelectTrigger className="w-40 cursor-pointer" aria-label={`특정 ${otherLabel}`}>
                <SelectValue>
                  {(value) => (value === NO_TARGET ? "선택 안 함" : others[Number(value)]?.name ?? "선택 안 함")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TARGET}>선택 안 함</SelectItem>
                {others.map((other, index) => (
                  <SelectItem key={index} value={String(index)}>
                    {other.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              aria-label={`특정 ${otherLabel}까지 분`}
              value={conditions.targetWithin ?? ""}
              onChange={(e) => set({ targetWithin: parseLimit(e.target.value) })}
              placeholder="없음"
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">분</span>
          </div>
        </div>
        <LimitField
          label="서로 차이 N분 이내"
          unit="분"
          value={conditions.diffWithin}
          onChange={(diffWithin) => set({ diffWithin })}
        />
        <LimitField
          label="환승 N회 이하"
          unit="회"
          value={conditions.maxTransfers}
          onChange={(maxTransfers) => set({ maxTransfers })}
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">정렬 (작은 순)</h3>
        <ToggleGroup
          label="정렬 기준"
          options={SORT_KEYS.map((key) => ({ value: key, label: SORT_LABELS[key] }))}
          value={conditions.sortBy}
          onChange={(sortBy) => set({ sortBy })}
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">
          순위{" "}
          <span className="font-normal text-muted-foreground">
            조건에 맞는 {passing}개 / 전체 {ranked.length}개
          </span>
        </h3>
        <ol className="space-y-1">
          {ranked.map((item, order) => (
              <li
                key={item.index}
                className={cn(
                  "flex flex-wrap items-baseline gap-x-2 rounded-lg px-2 py-1 text-sm",
                  !item.passes && "text-muted-foreground opacity-60",
                )}
              >
                <span className="w-6 tabular-nums text-muted-foreground">{order + 1}.</span>
                <span className="font-medium [overflow-wrap:anywhere]">{items[item.index]?.name}</span>
                <span className="tabular-nums">
                  {SORT_LABELS[conditions.sortBy]} {formatAggregateMinutes(item.stats[conditions.sortBy])}
                </span>
                {item.stats.hasMissing && <span className="text-xs">연결 없는 칸 있음</span>}
                {!item.passes && <span className="text-xs">조건 밖</span>}
              </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
