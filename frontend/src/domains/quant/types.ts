// 나스닥100 · 주요 ETF 확률 분석 대시보드 — /api/quant/probability(dashboard.json) 응답 타입.
// 값은 분석 스크립트(~/.hermes/scripts/quant_prob/quant_prob.py write_dashboard)가 만든다.

export type Dist = {
  n: number;
  median: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
  pup: number;
  mean: number;
} | null;

export type Regime = "low" | "mid" | "high" | "na";

export type NowRow = {
  ticker: string;
  above50: boolean;
  above200: boolean;
  /** 1년(252일) 최고가 대비 */
  dd: number;
  regime: Regime;
  /** 20일 실현변동성의 지난 3년 내 순위 */
  volpct: number;
  mom126: number;
  rsi14: number;
  /** 현재 낙폭 구간("−15~−5%" 등) — 회복 확률 표에서 현재 행을 표시 */
  bucket: string | null;
  hist63: Dist;
  hist126: Dist;
};

export type RecoverRow = {
  bucket: string;
  p63: number | null;
  p126: number | null;
  p252: number | null;
  n: number | null;
};

export type Cell = {
  above: boolean;
  regime: Regime;
  n: number;
  median: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
  pup: number;
  mean: number;
  ci_lo: number | null;
  ci_hi: number | null;
};

export type EraRow = { era: string; above: Dist; below: Dist };

export type Metrics = { cagr: number; mdd: number; sharpe: number; worst12: number; avg_invest: number | null };

export type Dashboard = {
  as_of: string;
  generated_at: string;
  universe: { ndx: number; etf: number; median_years: number | null };
  breadth: { sma50: number; sma200: number };
  now: NowRow[];
  recover: Record<string, RecoverRow[]>;
  cells: Record<string, Cell[]>;
  eras: Record<string, EraRow[]>;
  base: Record<string, Record<string, Dist>>;
  alloc: {
    start: string;
    end: string;
    prob: Metrics;
    ew: Metrics;
    dsharpe: number;
    dcagr: number;
    dci: number[] | null;
    brier: number;
    brier_base: number;
    p_std: number;
    /** [기준일, {티커: 가중치}] — 최근 리밸런스 때의 확률 배분 가중치 */
    last_weights: [string, Record<string, number>] | null;
    calib: Record<string, { n: number; pred: number; real: number }>;
    eras: [string, number, number][];
  };
  caveats: string[];
};
