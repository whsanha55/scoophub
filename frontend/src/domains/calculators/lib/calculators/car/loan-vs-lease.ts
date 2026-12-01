import type { LoanVsLeaseInput, LoanVsLeaseResult } from "@/domains/calculators/lib/data/car/types";

function pmt(principal: number, annualRate: number, months: number): number {
  if (annualRate === 0) return Math.round(principal / months);
  const r = annualRate / 100 / 12;
  const factor = Math.pow(1 + r, months);
  return Math.round(principal * r * factor / (factor - 1));
}

export function calculateLoanVsLease(input: LoanVsLeaseInput): LoanVsLeaseResult {
  const vehiclePriceWon = input.vehiclePrice * 10000;

  // Loan calculation
  const loanPrincipal = (input.vehiclePrice - input.loan.downPayment) * 10000;
  const loanMonthly = pmt(loanPrincipal, input.loan.rate, input.loan.months);
  const loanTotal = loanMonthly * input.loan.months + input.loan.downPayment * 10000;

  // Lease calculation (평균잔액 기준 이자)
  const depositWon = input.lease.deposit * 10000;
  const residualWon = vehiclePriceWon * input.lease.residualRate / 100;
  const leasePrincipal = vehiclePriceWon - depositWon - residualWon;
  const avgBalance = (leasePrincipal + residualWon) / 2;
  const leaseInterest = avgBalance * input.lease.leaseRate / 100 / 12;
  const leaseMonthly = Math.round(leasePrincipal / input.lease.months + leaseInterest);
  const leaseTotal = leaseMonthly * input.lease.months + depositWon;

  return {
    loan: {
      monthlyPayment: loanMonthly,
      totalPayment: loanTotal,
      ownership: true,
    },
    lease: {
      monthlyPayment: leaseMonthly,
      totalPayment: leaseTotal,
      ownership: false,
    },
    difference: Math.abs(loanTotal - leaseTotal),
  };
}
