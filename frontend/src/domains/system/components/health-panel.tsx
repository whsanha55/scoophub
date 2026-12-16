"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw } from "lucide-react";
import { useHealth } from "../hooks/use-health";
import { useDiagnosis } from "../hooks/use-diagnosis";
import { diagnosisBadge } from "../lib/diagnosis";

// 두 "정상" 배지는 같은 초록이다 — 자가진단 항목만 초록이면 서비스 상태의 "정상"이 다른 뜻처럼 보인다
const PASSED_BADGE_CLASS = "bg-green-500/15 text-green-600 dark:text-green-400";

export function HealthPanel() {
  const { health, loading, error, fetchHealth } = useHealth();
  const {
    diagnosis,
    loading: diagnosisLoading,
    error: diagnosisError,
    refresh: refreshDiagnosis,
  } = useDiagnosis();

  useEffect(() => {
    fetchHealth();
    refreshDiagnosis();
  }, [fetchHealth, refreshDiagnosis]);

  const refreshAll = () => {
    fetchHealth();
    refreshDiagnosis();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">서비스 상태</h2>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={loading || diagnosisLoading}
          >
            <RefreshCw className="h-4 w-4 mr-1" />
            새로고침
          </Button>
        </div>

        {loading && !health && (
          <Skeleton className="h-24 w-full" />
        )}

        {error && (
          <p className="text-destructive text-sm">{error}</p>
        )}

        {!loading && !error && !health && (
          <p className="text-muted-foreground text-sm">헬스 정보를 불러올 수 없습니다</p>
        )}

        {health && (
          <div className="flex items-center gap-2">
            <Badge
              variant={health.status === "ok" ? "default" : "destructive"}
              className={health.status === "ok" ? PASSED_BADGE_CLASS : undefined}
            >
              {health.status === "ok" ? "정상" : "오류"}
            </Badge>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">자가진단 — 지하철 데이터</h2>
          <p className="text-sm text-muted-foreground">
            크롤 헬스 잡(매일 07:00)이 같은 점검을 돌려 실패가 있으면 시스템 자가진단 스레드에 알린다.
            여기서 다시 점검해도 알림은 보내지 않는다.
          </p>
        </div>

        {diagnosisLoading && !diagnosis && (
          <Skeleton className="h-24 w-full" />
        )}

        {diagnosisError && (
          <p className="text-destructive text-sm">{diagnosisError}</p>
        )}

        {diagnosis && (
          <>
            <ul className="space-y-1">
              {diagnosis.items.map((item) => {
                const state = diagnosisBadge(item);
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge
                      variant={state === "실패" ? "destructive" : state === "정상" ? "default" : "outline"}
                      className={state === "정상" ? PASSED_BADGE_CLASS : undefined}
                    >
                      {state}
                    </Badge>
                    <span className="font-medium">{item.label}</span>
                    <span className="text-muted-foreground">{item.detail}</span>
                  </li>
                );
              })}
            </ul>
            {!diagnosis.healthy && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <p className="font-medium">복구 — {diagnosis.recovery.summary}</p>
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-xs">
                  {diagnosis.recovery.steps.join("\n")}
                </pre>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
