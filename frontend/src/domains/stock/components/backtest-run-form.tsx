"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/shared/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FAMILY_LABELS,
  FILTER_KEYS,
  PARAM_LABELS,
  type BacktestStrategy,
  type RunRequest,
} from "../lib/backtest";

interface BacktestRunFormProps {
  strategies: BacktestStrategy[];
  running: boolean;
  error: string | null;
  onRun: (req: RunRequest) => void;
}

const MODES: { value: RunRequest["mode"]; label: string; hint: string }[] = [
  {
    value: "walk_forward",
    label: "격자 탐색",
    hint: "3년 학습 → 1년 검정을 밀며 파라미터를 고른다. 격차(전체 구간 최적 − 검정)로 과적합을 잰다.",
  },
  {
    value: "full",
    label: "전체 구간",
    hint: "파라미터 하나를 10년 전체에 적용. 참고용 — 과적합을 걸러 주지 않는다.",
  },
];

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

// 실행은 super 만(비로그인·비-super 에게는 폼 대신 안내). 실행은 수십 초 걸리고 기록이 남으므로 재시도하지 않는다.
export function BacktestRunForm({ strategies, running, error, onRun }: BacktestRunFormProps) {
  const { user, loading: authLoading } = useAuth();
  const [strategyId, setStrategyId] = useState(strategies[0]?.id ?? "");
  const [mode, setMode] = useState<RunRequest["mode"]>("walk_forward");
  const [custom, setCustom] = useState(false);
  const [params, setParams] = useState<Record<string, number>>({});

  if (authLoading || !user?.is_super) {
    return (
      <p className="text-sm text-muted-foreground">
        실행은 관리자만 할 수 있습니다. 저장된 결과는 아래에서 볼 수 있습니다.
      </p>
    );
  }

  const strategy = strategies.find((s) => s.id === strategyId) ?? strategies[0];
  if (!strategy) return null;
  const activeParams = Object.keys(params).length ? params : strategy.defaults;

  const chooseStrategy = (id: string) => {
    setStrategyId(id);
    setParams({ ...(strategies.find((s) => s.id === id)?.defaults ?? {}) });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // 격자 탐색은 "직접 지정"을 켠 경우에만 파라미터를 고정한다(그 조합 하나만 검정)
    const fix = mode === "full" || custom;
    onRun({ strategy_id: strategy.id, mode, params: fix ? activeParams : undefined });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="backtest-strategy">전략</Label>
          <select
            id="backtest-strategy"
            className={selectClass}
            value={strategy.id}
            onChange={(e) => chooseStrategy(e.target.value)}
          >
            {strategies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} — {FAMILY_LABELS[s.family] ?? s.family}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">{strategy.description}</p>
        </div>

        <div className="space-y-2">
          <Label>방식</Label>
          <div className="flex gap-4">
            {MODES.map((m) => (
              <Label key={m.value} className="flex items-center gap-2 font-normal">
                <input
                  type="radio"
                  name="backtest-mode"
                  value={m.value}
                  checked={mode === m.value}
                  onChange={() => setMode(m.value)}
                  className="size-4"
                />
                {m.label}
              </Label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{MODES.find((m) => m.value === mode)?.hint}</p>
        </div>
      </div>

      <div className="space-y-2">
        {mode === "walk_forward" && (
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox checked={custom} onCheckedChange={(v) => setCustom(v === true)} />
            파라미터를 직접 지정 (끄면 전략 격자 전체를 탐색)
          </Label>
        )}
        {(mode === "full" || custom) && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(activeParams).map(([k, v]) => {
              // 0/1 토글형 옵션은 체크박스, 숫자 파라미터는 입력란
              const isFlag = FILTER_KEYS.includes(k) && k !== "adx_min" && k !== "breadth_min";
              return isFlag ? (
                <Label key={k} className="flex items-center gap-2 text-sm font-normal">
                  <Checkbox
                    checked={v > 0}
                    onCheckedChange={(checked) => setParams({ ...activeParams, [k]: checked ? 1 : 0 })}
                  />
                  {PARAM_LABELS[k] ?? k}
                </Label>
              ) : (
                <div key={k} className="space-y-1">
                  <Label htmlFor={`bt-${k}`} className="text-xs text-muted-foreground">
                    {PARAM_LABELS[k] ?? k}
                  </Label>
                  <Input
                    id={`bt-${k}`}
                    type="number"
                    step="any"
                    value={v}
                    onChange={(e) => setParams({ ...activeParams, [k]: Number(e.target.value) })}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={running} className="cursor-pointer">
          {running ? "실행 중... (수십 초)" : "실행"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
