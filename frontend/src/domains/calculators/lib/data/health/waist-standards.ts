import type { Gender } from "@/domains/calculators/lib/data/health/types";

/**
 * Abdominal obesity standards
 * Source: Korean Society for the Study of Obesity, 2024 | Surveyed: 2026-03-21
 */
export const WAIST_THRESHOLDS: Record<Gender, number> = {
  male: 90, // cm
  female: 85, // cm
};

/**
 * WHR (Waist-Hip Ratio) risk thresholds
 */
export const WHR_RISK_THRESHOLDS: Record<Gender, { moderate: number; high: number }> = {
  male: { moderate: 0.9, high: 1.0 },
  female: { moderate: 0.8, high: 0.85 },
};

/**
 * WHtR (Waist-Height Ratio) risk threshold
 * >= 0.5 is considered health risk
 */
export const WHTR_RISK_THRESHOLD = 0.5;

export const lastUpdated = "2026-03-21";
