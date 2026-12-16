"use client";

import { useState, useCallback } from "react";
import type { DiagnosisReport } from "../types";
import { fetchDiagnosis } from "../lib/diagnosis";

export function useDiagnosis() {
  const [diagnosis, setDiagnosis] = useState<DiagnosisReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDiagnosis(await fetchDiagnosis());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  return { diagnosis, loading, error, refresh };
}
