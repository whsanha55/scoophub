import type { VehicleType } from "@/domains/calculators/lib/data/car/types";

export const DISPLACEMENT_RANGES: Record<VehicleType, { min: number; max: number } | null> = {
  passenger: { min: 1000, max: 6000 },
  compact: { min: 660, max: 1000 },
  van_truck: { min: 1000, max: 6000 },
  ev: null, // hidden
};

export function validateDisplacement(vehicleType: VehicleType, value: number): string | null {
  const range = DISPLACEMENT_RANGES[vehicleType];
  if (!range) return null; // EV: no validation
  if (value < range.min || value > range.max) {
    return `배기량은 ${range.min}~${range.max}cc 범위로 입력하세요.`;
  }
  if (vehicleType === "compact" && value > 1000) {
    return "경차는 1,000cc 이하여야 합니다.";
  }
  return null;
}

export function validatePrice(value: number): string | null {
  if (value < 100 || value > 30000) {
    return "차량 가격은 100~30,000만원 범위로 입력하세요.";
  }
  return null;
}

export function validateMonthlyDistance(value: number): string | null {
  if (value < 100 || value > 10000) {
    return "월 주행거리는 100~10,000km 범위로 입력하세요.";
  }
  return null;
}

export function validateFuelEfficiency(value: number): string | null {
  if (value < 1 || value > 50) {
    return "연비는 1~50 범위로 입력하세요.";
  }
  return null;
}

export function validateFuelPrice(value: number): string | null {
  if (value < 100 || value > 5000) {
    return "유가는 100~5,000원 범위로 입력하세요.";
  }
  return null;
}
