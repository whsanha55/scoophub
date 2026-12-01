// 부가가치세 계산
// 간이과세자 업종별 부가가치율 (2025년 기준)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2389&cntntsId=7693
// 조사일: 2026-03-17

export const SIMPLIFIED_VAT_RATES: Record<string, { label: string; rate: number }> = {
  retail: { label: "소매업", rate: 15 },
  manufacturing: { label: "제조업", rate: 20 },
  hospitality: { label: "음식점업", rate: 15 },
  construction: { label: "건설업", rate: 30 },
  realestate: { label: "부동산임대업", rate: 40 },
  service: { label: "서비스업 등 기타", rate: 30 },
};

export interface VatInput {
  type: "general" | "simplified";
  salesAmount: number;
  purchaseAmount: number;
  simplifiedIndustry?: string;
}

export interface VatResult {
  salesTax: number;
  purchaseTax: number;
  vatPayable: number;
  // For comparison
  generalVat?: number;
  simplifiedVat?: number;
}

export function calculateVat(input: VatInput): VatResult {
  if (input.type === "general") {
    const salesTax = Math.round(input.salesAmount * 0.1);
    const purchaseTax = Math.round(input.purchaseAmount * 0.1);
    const vatPayable = salesTax - purchaseTax;

    // Simplified comparison
    const defaultRate = 30;
    const simplifiedVat = Math.round(input.salesAmount * 0.1 * (defaultRate / 100));

    return { salesTax, purchaseTax, vatPayable, generalVat: vatPayable, simplifiedVat };
  } else {
    const rate = input.simplifiedIndustry
      ? (SIMPLIFIED_VAT_RATES[input.simplifiedIndustry]?.rate ?? 30)
      : 30;
    const salesTax = Math.round(input.salesAmount * 0.1);
    const vatPayable = Math.round(salesTax * (rate / 100));
    const purchaseTax = 0; // simplified doesn't deduct purchase tax normally

    // General comparison
    const generalPurchaseTax = Math.round(input.purchaseAmount * 0.1);
    const generalVat = salesTax - generalPurchaseTax;

    return { salesTax, purchaseTax, vatPayable, generalVat, simplifiedVat: vatPayable };
  }
}
