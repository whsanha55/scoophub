"use client";

import { useCallback, useState } from "react";
import type { ApiResponse } from "@/shared/types";
import type { BacktestRun, BacktestStrategy, RunRequest } from "../lib/backtest";

// 에러 본문은 legacy 호환 {"detail": "..."} (성공은 ApiResponse 래핑).
async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") return body.detail;
    return body?.error?.message || `요청 실패 (${res.status})`;
  } catch {
    return `요청 실패 (${res.status})`;
  }
}

export function useBacktestStrategies() {
  const [strategies, setStrategies] = useState<BacktestStrategy[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStrategies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stock/backtest/strategies");
      const data: ApiResponse<BacktestStrategy[]> = await res.json();
      if (data.success && data.data) {
        setStrategies(data.data);
      } else {
        setError(data.error?.message || "전략 목록을 불러오지 못했습니다");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "전략 목록을 불러오지 못했습니다");
    } finally {
      setLoading(false);
    }
  }, []);

  return { strategies, loading, error, fetchStrategies };
}

export function useBacktestRuns() {
  const [runs, setRuns] = useState<BacktestRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 성공하면 받은 목록을 돌려줘 호출자가 첫 건을 바로 선택할 수 있게 한다
  const fetchRuns = useCallback(async (): Promise<BacktestRun[]> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stock/backtest/runs?limit=50");
      const data: ApiResponse<BacktestRun[]> = await res.json();
      if (data.success && data.data) {
        setRuns(data.data);
        return data.data;
      } else {
        setError(data.error?.message || "실행 기록을 불러오지 못했습니다");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "실행 기록을 불러오지 못했습니다");
    } finally {
      setLoading(false);
    }
    return [];
  }, []);

  // 403(비-super)·400(잘못된 전략)은 throw 해서 폼이 문구로 보여준다. 자동 재시도하지 않는다(실행이 중복 저장되므로).
  const run = useCallback(async (req: RunRequest): Promise<BacktestRun> => {
    const res = await fetch("/api/stock/backtest/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await readError(res));
    const data: ApiResponse<BacktestRun> = await res.json();
    if (!data.success || !data.data) throw new Error(data.error?.message || "실행에 실패했습니다");
    setRuns((prev) => [data.data!, ...prev.filter((r) => r.id !== data.data!.id)]);
    return data.data;
  }, []);

  // 목록은 equity 가 비어 있어 상세 1건을 다시 가져온다
  const fetchRun = useCallback(async (id: number): Promise<BacktestRun | null> => {
    const res = await fetch(`/api/stock/backtest/runs/${id}`);
    const data: ApiResponse<BacktestRun> = await res.json();
    return data.success && data.data ? data.data : null;
  }, []);

  return { runs, loading, error, fetchRuns, run, fetchRun };
}
