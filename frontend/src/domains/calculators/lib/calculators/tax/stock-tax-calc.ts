// Foreign stock capital gains tax calculator
// Source: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=8800 | Survey date: 2026-03-20

export interface StockTrade {
  name: string;        // stock name
  buyAmount: number;   // purchase amount (KRW)
  sellAmount: number;  // sale amount (KRW)
  fees: number;        // fees (KRW)
}

export interface StockTaxInput {
  trades: StockTrade[];
}

export interface StockTaxResult {
  trades: {
    name: string;
    gain: number;          // per-stock capital gain
  }[];
  totalGain: number;       // aggregated gain (profit-loss netting)
  basicDeduction: number;  // basic deduction 2.5M KRW
  taxBase: number;         // taxable base
  capitalGainsTax: number; // capital gains tax (20%)
  localTax: number;        // local income tax (2%)
  totalTax: number;        // total tax payable (22%)
  effectiveRate: number;   // effective tax rate (%)
}

const BASIC_DEDUCTION = 2_500_000;

export function calculateStockTax(input: StockTaxInput): StockTaxResult {
  // 1. Per-stock capital gain = sellAmount - buyAmount - fees
  const trades = input.trades.map((t) => ({
    name: t.name,
    gain: t.sellAmount - t.buyAmount - t.fees,
  }));

  // 2. Aggregated gain with profit-loss netting
  const totalGain = trades.reduce((sum, t) => sum + t.gain, 0);

  // 3. Tax base = max(totalGain - basicDeduction, 0)
  const basicDeduction = Math.min(BASIC_DEDUCTION, Math.max(totalGain, 0));
  const taxBase = Math.max(totalGain - BASIC_DEDUCTION, 0);

  // 4. Capital gains tax = taxBase * 20%
  const capitalGainsTax = Math.floor(taxBase * 0.20);

  // 5. Local income tax = capitalGainsTax * 10% (= taxBase * 2%)
  const localTax = Math.floor(capitalGainsTax * 0.10);

  // 6. Total tax = capitalGainsTax + localTax
  const totalTax = capitalGainsTax + localTax;

  // 7. Effective rate = (totalTax / totalGain) * 100 when totalGain > 0
  const effectiveRate =
    totalGain > 0
      ? Math.round((totalTax / totalGain) * 1000) / 10
      : 0;

  return {
    trades,
    totalGain,
    basicDeduction,
    taxBase,
    capitalGainsTax,
    localTax,
    totalTax,
    effectiveRate,
  };
}
