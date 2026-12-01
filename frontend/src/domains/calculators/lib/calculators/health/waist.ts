import type { Gender, WaistResult } from "@/domains/calculators/lib/data/health/types";
import {
  WAIST_THRESHOLDS,
  WHR_RISK_THRESHOLDS,
  WHTR_RISK_THRESHOLD,
} from "@/domains/calculators/lib/data/health/waist-standards";

/**
 * Calculate abdominal obesity metrics
 * - Abdominal obesity: male >= 90cm, female >= 85cm (Korean standard)
 * - WHR = waist / hip
 * - WHtR = waist / height (>= 0.5 = health risk)
 */
export function calculateWaist(input: {
  gender: Gender;
  heightCm: number;
  waistCm: number;
  hipCm?: number;
}): WaistResult {
  const { gender, heightCm, waistCm, hipCm } = input;

  const isAbdominalObesity = waistCm >= WAIST_THRESHOLDS[gender];

  const whtr = Math.round((waistCm / heightCm) * 1000) / 1000;
  const whtrRisk = whtr >= WHTR_RISK_THRESHOLD ? "위험" : "정상";

  let whr: number | undefined;
  let whrRisk: string | undefined;

  if (hipCm && hipCm > 0) {
    whr = Math.round((waistCm / hipCm) * 1000) / 1000;
    const thresholds = WHR_RISK_THRESHOLDS[gender];
    if (whr >= thresholds.high) {
      whrRisk = "높은 위험";
    } else if (whr >= thresholds.moderate) {
      whrRisk = "중간 위험";
    } else {
      whrRisk = "낮은 위험";
    }
  }

  return { isAbdominalObesity, whr, whrRisk, whtr, whtrRisk };
}
