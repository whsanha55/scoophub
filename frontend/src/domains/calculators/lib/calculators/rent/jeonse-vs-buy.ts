import { RATES } from "@/domains/calculators/lib/data/rent/rates";

export interface JeonseVsBuyInput {
  comparisonYears: 3 | 5 | 10;
  jeonseDeposit: number; // 만원
  jeonseOwnCapital: number;
  jeonseLoanRate: number; // %
  jeonseRenewalRate: number; // % (2-year renewal increase)
  purchasePrice: number; // 만원
  buyOwnCapital: number;
  mortgageRate: number; // %
  repaymentType:
    | "equalPrincipalInterest"
    | "equalPrincipal"
    | "bullet";
  expectedAppreciation: number; // annual %
  acquisitionTaxRate: number; // %
}

export interface YearlyBreakdown {
  year: number;
  jeonseCumulativeCost: number;
  buyCumulativeCost: number;
}

export interface JeonseVsBuyResult {
  jeonseTotalCost: number;
  buyTotalCost: number;
  buyAssetAppreciation: number;
  diff: number; // buy - jeonse (negative = buy is cheaper)
  advantage: "jeonse" | "buy" | "equal";
  yearlyBreakdown: YearlyBreakdown[];
  breakEvenAppreciation: number; // appreciation rate where costs are equal
}

export function calculateJeonseVsBuy(
  input: JeonseVsBuyInput
): JeonseVsBuyResult {
  const years = input.comparisonYears;

  // --- Jeonse costs ---
  let jeonseTotalCost = 0;
  let currentDeposit = input.jeonseDeposit;
  const yearlyBreakdown: YearlyBreakdown[] = [];

  for (let y = 1; y <= years; y++) {
    // Renewal every 2 years
    if (y > 1 && y % 2 === 1) {
      currentDeposit = Math.round(
        currentDeposit * (1 + input.jeonseRenewalRate / 100)
      );
    }
    const loanAmount = Math.max(0, currentDeposit - input.jeonseOwnCapital);
    const annualInterest = loanAmount * (input.jeonseLoanRate / 100);
    const annualInsurance =
      currentDeposit * (RATES.guaranteeInsuranceRate / 100);
    const annualOpportunityCost =
      input.jeonseOwnCapital * (RATES.opportunityCostRate / 100);

    jeonseTotalCost +=
      annualInterest + annualInsurance + annualOpportunityCost;

    yearlyBreakdown.push({
      year: y,
      jeonseCumulativeCost: Math.round(jeonseTotalCost),
      buyCumulativeCost: 0, // filled below
    });
  }

  // --- Buy costs ---
  const mortgageAmount = input.purchasePrice - input.buyOwnCapital;
  const acquisitionTax =
    input.purchasePrice * (input.acquisitionTaxRate / 100);

  let buyTotalCost = acquisitionTax;
  const monthlyRate = input.mortgageRate / 100 / 12;
  const totalMonths = 30 * 12; // 30-year mortgage

  // Monthly payment calculation
  let monthlyPayment: number;
  if (input.repaymentType === "bullet") {
    monthlyPayment = mortgageAmount * monthlyRate;
  } else if (input.repaymentType === "equalPrincipalInterest") {
    if (monthlyRate === 0) {
      monthlyPayment = mortgageAmount / totalMonths;
    } else {
      monthlyPayment =
        (mortgageAmount *
          monthlyRate *
          Math.pow(1 + monthlyRate, totalMonths)) /
        (Math.pow(1 + monthlyRate, totalMonths) - 1);
    }
  } else {
    // equalPrincipal - use average for simplicity
    const monthlyPrincipal = mortgageAmount / totalMonths;
    const avgBalance = mortgageAmount / 2;
    monthlyPayment = monthlyPrincipal + avgBalance * monthlyRate;
  }

  // Calculate interest portion for comparison period
  let remainingBalance = mortgageAmount;
  for (let y = 1; y <= years; y++) {
    let annualInterest = 0;
    for (let m = 0; m < 12; m++) {
      const interest = remainingBalance * monthlyRate;
      annualInterest += interest;
      if (input.repaymentType === "bullet") {
        // no principal payment
      } else if (input.repaymentType === "equalPrincipalInterest") {
        remainingBalance -= monthlyPayment - interest;
      } else {
        remainingBalance -= mortgageAmount / totalMonths;
      }
    }

    const annualOpportunityCost =
      input.buyOwnCapital * (RATES.opportunityCostRate / 100);
    buyTotalCost += annualInterest + annualOpportunityCost;

    yearlyBreakdown[y - 1].buyCumulativeCost = Math.round(buyTotalCost);
  }

  // Asset appreciation
  const buyAssetAppreciation =
    input.purchasePrice *
      Math.pow(1 + input.expectedAppreciation / 100, years) -
    input.purchasePrice;

  const buyNetCost = buyTotalCost - buyAssetAppreciation;
  const diff = buyNetCost - jeonseTotalCost;

  let advantage: "jeonse" | "buy" | "equal";
  if (Math.abs(diff) < 10) {
    advantage = "equal";
  } else if (diff > 0) {
    advantage = "jeonse";
  } else {
    advantage = "buy";
  }

  // Break-even appreciation: find rate where buyNetCost = jeonseTotalCost
  // buyTotalCost - price * ((1+r)^n - 1) = jeonseTotalCost
  // price * ((1+r)^n - 1) = buyTotalCost - jeonseTotalCost
  const neededAppreciation = buyTotalCost - jeonseTotalCost;
  let breakEvenAppreciation: number;
  if (neededAppreciation <= 0) {
    breakEvenAppreciation = 0;
  } else {
    const ratio = neededAppreciation / input.purchasePrice + 1;
    breakEvenAppreciation =
      (Math.pow(ratio, 1 / years) - 1) * 100;
  }

  return {
    jeonseTotalCost: Math.round(jeonseTotalCost),
    buyTotalCost: Math.round(buyTotalCost),
    buyAssetAppreciation: Math.round(buyAssetAppreciation),
    diff: Math.round(diff),
    advantage,
    yearlyBreakdown,
    breakEvenAppreciation:
      Math.round(breakEvenAppreciation * 100) / 100,
  };
}
