import type { VehicleType, Region, DriverAge } from "@/domains/calculators/lib/data/car/types";

// === Acquisition Tax Rates ===
export const ACQUISITION_TAX_RATES: Record<VehicleType, number> = {
  passenger: 0.07,
  compact: 0.04,
  van_truck: 0.05,
  ev: 0.07,
};

// === Bond Purchase Rates (2026 basis) ===
// Region -> displacement bracket -> rate
// Source: Seoul city bond ordinance, MOIS 2022.12 | Survey: 2026-03-20
// Note: Seoul <1,600cc exemption ended 2025.12.31, conservatively applying 9%
export const BOND_PURCHASE_RATES: Record<Region, { maxCc: number; rate: number }[]> = {
  seoul: [
    { maxCc: 1000, rate: 0.0 },
    { maxCc: 1600, rate: 0.09 },
    { maxCc: 2000, rate: 0.12 },
    { maxCc: Infinity, rate: 0.20 },
  ],
  gyeonggi: [
    { maxCc: 1600, rate: 0.0 },
    { maxCc: 2000, rate: 0.08 },
    { maxCc: Infinity, rate: 0.12 },
  ],
  busan: [
    { maxCc: 2000, rate: 0.0 },
    { maxCc: Infinity, rate: 0.05 },
  ],
  daegu: [
    { maxCc: 2000, rate: 0.0 },
    { maxCc: Infinity, rate: 0.05 },
  ],
  incheon: [
    { maxCc: 2000, rate: 0.0 },
    { maxCc: Infinity, rate: 0.08 },
  ],
  other: [
    { maxCc: 2000, rate: 0.0 },
    { maxCc: Infinity, rate: 0.05 },
  ],
};

// Bond loss rate (discount sale rate, approximate)
export const BOND_LOSS_RATE = 0.05;

// Plate fee (fixed)
export const PLATE_FEE = 2000;

// === Car Tax (cc-based) ===
// Source: Local Tax Act Article 127, 128 | Survey: 2026-03-20
export const CAR_TAX_RATES = {
  non_business: [
    { maxCc: 1000, rate: 80 },
    { maxCc: 1600, rate: 140 },
    { maxCc: Infinity, rate: 200 },
  ],
  business: [
    { maxCc: 1600, rate: 18 },
    { maxCc: 2500, rate: 19 },
    { maxCc: Infinity, rate: 24 },
  ],
};

// EV car tax (fixed annual)
export const EV_CAR_TAX_BASE = 100000;

// Education tax rate
export const EDUCATION_TAX_RATE = 0.3;

// Age discount (vehicle age -> discount rate)
// 3yr: 5%, 4yr: 10%, ..., 12yr+: 50%
export function getAgeDiscountRate(vehicleAge: number): number {
  if (vehicleAge < 3) return 0;
  if (vehicleAge >= 12) return 0.5;
  return (vehicleAge - 2) * 0.05;
}

// === Prepayment Discount Rates (2025 기준, 공제율 3%) ===
// Source: 강릉시청 자동차세 안내 | Survey: 2026-05-30
export const PREPAYMENT_DISCOUNT_RATES: { month: 1 | 3 | 6 | 9; rate: number }[] = [
  { month: 1, rate: 0.0275 },
  { month: 3, rate: 0.0226 },
  { month: 6, rate: 0.0151 },
  { month: 9, rate: 0.0076 },
];

// === Default Estimates ===
export const DEFAULT_FUEL_EFFICIENCY: Record<string, number> = {
  gasoline: 12,
  diesel: 14,
  lpg: 9.5,
  electric: 5.0, // km/kWh
};

export const DEFAULT_INSURANCE: Record<DriverAge, number> = {
  "20s": 110, // manwon
  "30s": 60,
  "40s": 70,
  "50s": 80,
  "60s_plus": 90,
};

export const DEFAULT_REPAIR: Record<string, number> = {
  "1-3": 20, // manwon
  "4-6": 40,
  "7-10": 60,
  "11+": 80,
};

export function getDefaultRepair(vehicleAge: number, isEv: boolean): number {
  let base: number;
  if (vehicleAge <= 3) base = 20;
  else if (vehicleAge <= 6) base = 40;
  else if (vehicleAge <= 10) base = 60;
  else base = 80;
  return isEv ? Math.round(base * 0.5) : base;
}

// === Discount Limits ===
export const DISCOUNT_LIMITS = {
  compact: 750000, // max acquisition tax exemption for compact
  ev: 1400000, // max acquisition tax exemption for EV (until 2026.12.31)
  multi_child_3_6seat: 1400000,
  multi_child_3_7seat: 2000000,
  multi_child_2: 700000, // 50% discount, max 700,000
};

// === Labels ===
export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  passenger: "비영업용 승용",
  compact: "경차",
  van_truck: "승합/화물",
  ev: "전기차",
};

export const REGION_LABELS: Record<Region, string> = {
  seoul: "서울",
  gyeonggi: "경기",
  busan: "부산",
  daegu: "대구",
  incheon: "인천",
  other: "기타",
};

export const FUEL_TYPE_LABELS: Record<string, string> = {
  gasoline: "가솔린",
  diesel: "디젤",
  lpg: "LPG",
  electric: "전기",
};

export const DRIVER_AGE_LABELS: Record<DriverAge, string> = {
  "20s": "20대",
  "30s": "30대",
  "40s": "40대",
  "50s": "50대",
  "60s_plus": "60대 이상",
};

export const RISK_LEVEL_LABELS = {
  safe: { label: "안전", color: "text-tone-green-fg", bg: "bg-tone-green" },
  caution: { label: "주의", color: "text-tone-orange-fg", bg: "bg-tone-orange" },
  danger: { label: "위험", color: "text-tone-orange-fg", bg: "bg-tone-orange" },
  car_poor: { label: "카푸어", color: "text-tone-pink-fg", bg: "bg-tone-pink" },
};
