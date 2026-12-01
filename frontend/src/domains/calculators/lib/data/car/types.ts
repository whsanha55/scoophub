// === Vehicle Types ===
export type VehicleType = "passenger" | "compact" | "van_truck" | "ev";
export type FuelType = "gasoline" | "diesel" | "lpg" | "electric";
export type VehicleCondition = "new" | "used";
export type DiscountType = "multi_child_3" | "multi_child_2" | "disabled" | "veteran";
export type Region = "seoul" | "gyeonggi" | "busan" | "daegu" | "incheon" | "other";
export type DriverAge = "20s" | "30s" | "40s" | "50s" | "60s_plus";
export type Purpose = "non_business" | "business";

// === Purchase Cost ===
export interface PurchaseCostInput {
  price: number; // manwon
  vehicleType: VehicleType;
  condition: VehicleCondition;
  displacement: number; // cc (0 for EV)
  region: Region;
  discounts: DiscountType[];
}

export interface PurchaseCostResult {
  vehiclePrice: number; // won
  acquisitionTax: number; // after discount
  acquisitionTaxBeforeDiscount: number;
  bondCost: number; // actual burden (discount sale)
  bondGrossAmount: number; // gross bond purchase
  plateFee: number; // 2,000 won
  totalCost: number;
  discountAmount: number;
  discountDescription: string;
}

// === Car Tax ===
export interface CarTaxInput {
  vehicleType: VehicleType;
  displacement: number;
  registrationYear: number;
  purpose: Purpose;
}

export interface CarTaxResult {
  baseTax: number;
  ageDiscountRate: number;
  ageDiscountAmount: number;
  adjustedTax: number;
  educationTax: number;
  totalAnnual: number;
  prepayments: PrepaymentOption[];
}

export interface PrepaymentOption {
  month: 1 | 3 | 6 | 9;
  discountRate: number;
  discountAmount: number;
  payAmount: number;
}

// === Maintenance Cost ===
export interface MaintenanceCostInput {
  vehicleType: VehicleType;
  fuelType: FuelType;
  fuelEfficiency: number;
  monthlyDistance: number; // km
  fuelPrice: number; // won per L or kWh
  displacement: number;
  vehicleAge: number;
  purpose: Purpose;
  annualInsurance: number; // manwon
  driverAge: DriverAge;
  monthlyParking: number; // manwon
  annualRepair: number; // manwon
}

export interface MaintenanceCostResult {
  fuel: { monthly: number; annual: number };
  carTax: { monthly: number; annual: number };
  insurance: { monthly: number; annual: number };
  repair: { monthly: number; annual: number };
  parking: { monthly: number; annual: number };
  totalMonthly: number;
  totalAnnual: number;
}

// === EV Compare ===
export interface EvCompareInput {
  ice: { fuelType: FuelType; efficiency: number; displacement: number; price: number };
  ev: { efficiency: number; price: number };
  monthlyDistance: number;
  fuelPrice: number; // won per L
  electricityPrice: number; // won per kWh
  years: number;
}

export interface EvCompareResult {
  iceAnnualMaintenance: number;
  evAnnualMaintenance: number;
  annualSaving: number;
  breakEvenYear: number | null;
  yearlyComparison: { year: number; iceCumulative: number; evCumulative: number }[];
}

// === Car Poor ===
export interface CarPoorInput {
  monthlyIncome: number; // manwon
  vehiclePrice: number; // manwon
  loanMonths: number;
  loanRate: number; // % annual
  monthlyMaintenance: number; // manwon
}

export interface CarPoorResult {
  monthlyLoanPayment: number; // won
  monthlyCarCost: number; // won
  incomeRatio: number; // %
  riskLevel: "safe" | "caution" | "danger" | "car_poor";
  recommendedMaxPrice: number; // manwon
}

// === Loan vs Lease ===
export interface LoanVsLeaseInput {
  vehiclePrice: number; // manwon
  loan: { months: number; rate: number; downPayment: number }; // manwon
  lease: { months: number; deposit: number; residualRate: number; leaseRate: number };
}

export interface LoanVsLeaseResult {
  loan: { monthlyPayment: number; totalPayment: number; ownership: boolean };
  lease: { monthlyPayment: number; totalPayment: number; ownership: boolean };
  difference: number;
}
