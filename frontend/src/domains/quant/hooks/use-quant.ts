"use client";

import { useCallback, useState } from "react";
import type { Dashboard } from "../types";

// /api/quant/probability 는 프론트 route handler 소유(백엔드 rewrite 제외) — 성공은 dashboard.json 그대로, 실패는 {"detail"}.
export function useQuant() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/quant/probability", { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.detail || `불러오지 못했습니다 (${res.status})`);
      } else if (body && Array.isArray(body.now)) {
        setData(body as Dashboard);
      } else {
        setError("응답 형식이 다릅니다");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "불러오지 못했습니다");
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, loading, error, refetch };
}
