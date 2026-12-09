// 백테스트 페이지 순수 로직 — API 응답 해석·판정·차트 계산 (node test 가 그대로 가져다 쓴다: @/ 별칭·enum 금지)
import { linePath } from "./chart";

export type BacktestStats = {
  cagr: number;
  max_drawdown: number;
  sharpe: number;
  exposure: number;
  trades_per_year: number;
};

export type BacktestStrategy = {
  id: string;
  family: string;
  description: string;
  cross_sectional: boolean;
  defaults: Record<string, number>;
  grid: Record<string, number[]>;
};

export type BacktestWindow = {
  train: string;
  test: string;
  best: Record<string, number>;
  train_sharpe: number;
  test_sharpe: number;
  test_cagr: number;
  test_max_drawdown: number;
};

export type BacktestRun = {
  id: number;
  strategy_id: string;
  family: string;
  mode: "walk_forward" | "full";
  params: Record<string, number>;
  grid: Record<string, number[]>;
  metrics: {
    oos?: BacktestStats;
    benchmark_oos?: BacktestStats;
    full?: BacktestStats;
    benchmark?: BacktestStats;
    full_sample?: BacktestStats;
    overfit_gap_sharpe?: number;
    train_avg_sharpe?: number | null;
    windows?: number;
    turnover_per_year?: number;
  };
  /** [[yyyy-mm-dd, nav], …] — 목록 조회에서는 빈 배열 */
  equity: [string, number][];
  detail: {
    windows?: BacktestWindow[];
    pick_counts?: Record<string, Record<string, number>>;
    benchmark_equity?: [string, number][];
  };
  start_date: string | null;
  end_date: string | null;
  tickers: number;
  duration_ms: number;
  created_at: string;
};

export type RunRequest = {
  strategy_id: string;
  mode: "walk_forward" | "full";
  params?: Record<string, number>;
};

export type Tone = "good" | "warn" | "bad" | "muted";

export const FAMILY_LABELS: Record<string, string> = {
  trend: "추세",
  mean_revert: "평균회귀",
  volatility: "변동성",
  momentum: "모멘텀",
};

export const PARAM_LABELS: Record<string, string> = {
  fast: "단기 MA",
  slow: "장기 MA",
  n: "기간",
  entry: "진입 (봉)",
  exit: "청산 (봉)",
  buy: "진입 RSI",
  sell: "청산 RSI",
  k: "k (σ 배수)",
  lookback: "룩백 (봉)",
  top_n: "종목 수",
  rebalance: "리밸런스 (봉)",
  adx_min: "ADX 최소",
  obv_up: "OBV 상승만",
  above_sma200: "200일선 위만",
  vol_target: "변동성 목표",
  x: "신고가 이탈 허용",
  abs_mom: "절대 모멘텀(양수만)",
  inv_vol: "변동성 역수 가중",
  breadth_min: "시장 국면(200일선 위 비율 최소)",
};

/** 종목별 전략의 공통 필터 — 0 이면 "끔"이라 파라미터 표기에서 뺀다 */
export const FILTER_KEYS = ["adx_min", "obv_up", "above_sma200", "abs_mom", "inv_vol", "breadth_min"];

/** 격차(전체 구간 최적 Sharpe − OOS Sharpe)가 이 값보다 크면 학습 성적이 낙관이라는 뜻 */
export const OVERFIT_GAP_WARN = 0.2;

/** 모드에 따라 내세우는 지표 — walk_forward 는 OOS, full 은 전체 구간 */
export function headline(run: BacktestRun): {
  stats: BacktestStats | null;
  benchmark: BacktestStats | null;
  gap: number | null;
} {
  const m = run.metrics;
  if (run.mode === "full") {
    return { stats: m.full ?? null, benchmark: m.benchmark ?? null, gap: null };
  }
  return { stats: m.oos ?? null, benchmark: m.benchmark_oos ?? null, gap: m.overfit_gap_sharpe ?? null };
}
/** 판정 문구 — 색만으로 알리지 않도록 문장으로 쓴다 */
export function verdicts(run: BacktestRun): { tone: Tone; text: string }[] {
  const { stats, benchmark, gap } = headline(run);
  if (!stats || !benchmark) return [];
  const out: { tone: Tone; text: string }[] = [];
  const d = stats.sharpe - benchmark.sharpe;
  if (d > 0) {
    out.push({ tone: "good", text: `단순 보유보다 Sharpe ${fmtSharpe(d)} 높음 (${fmtSharpe(stats.sharpe)} vs ${fmtSharpe(benchmark.sharpe)})` });
  } else {
    out.push({ tone: "bad", text: `단순 보유보다 Sharpe ${fmtSharpe(-d)} 낮음 (${fmtSharpe(stats.sharpe)} vs ${fmtSharpe(benchmark.sharpe)})` });
  }
  const mddRatio = benchmark.max_drawdown !== 0 ? stats.max_drawdown / benchmark.max_drawdown : 1;
  if (mddRatio < 0.75) {
    out.push({ tone: "good", text: `최대 낙폭은 보유의 ${Math.round(mddRatio * 100)}% (${fmtPct(stats.max_drawdown)} vs ${fmtPct(benchmark.max_drawdown)})` });
  } else if (mddRatio > 1.25) {
    out.push({ tone: "bad", text: `최대 낙폭이 보유보다 큼 (${fmtPct(stats.max_drawdown)} vs ${fmtPct(benchmark.max_drawdown)})` });
  }
  if (stats.exposure < 0.3) {
    out.push({ tone: "warn", text: `평균 노출 ${fmtPct(stats.exposure)} — 현금이 많아 수익이 작음` });
  }
  if (gap != null) {
    if (gap > OVERFIT_GAP_WARN) {
      out.push({ tone: "bad", text: `과적합 경고 — 전체 구간 최적 Sharpe가 OOS보다 ${fmtSharpe(gap)} 높음 (학습 성적을 믿으면 안 됨)` });
    } else if (gap > OVERFIT_GAP_WARN / 2) {
      out.push({ tone: "warn", text: `전체 구간 최적이 OOS보다 Sharpe ${fmtSharpe(gap)} 높음 — 다소 낙관적` });
    } else {
      out.push({ tone: "good", text: `과적합 없음 — 전체 구간 최적과 OOS 의 격차 ${fmtSharpe(gap)}` });
    }
  }
  const windows = run.detail.windows ?? [];
  const losses = windows.filter((w) => w.test_sharpe < 0).length;
  if (windows.length > 0 && losses >= windows.length / 2) {
    out.push({ tone: "warn", text: `검정 ${windows.length}창 중 ${losses}창이 손실` });
  }
  const flips = unstableParams(run);
  const core = flips.filter((k) => !FILTER_KEYS.includes(k));
  if (core.length > 0) {
    out.push({ tone: "warn", text: `창마다 바뀐 파라미터: ${core.map((k) => PARAM_LABELS[k] ?? k).join(", ")}` });
  }
  if (flips.some((k) => FILTER_KEYS.includes(k))) {
    out.push({ tone: "muted", text: "필터(ADX·OBV·200일선)는 창마다 뒤집혀 의미가 없음" });
  }
  return out;
}

/** walk-forward 창마다 값이 바뀐 파라미터 키 */
export function unstableParams(run: BacktestRun): string[] {
  const picks = run.detail.pick_counts ?? {};
  return Object.keys(picks).filter((k) => Object.keys(picks[k]).length > 1);
}

/** 내세우는 Sharpe 기준 내림차순. 가족 필터는 "all" 이면 전체 */
export function rankRuns(runs: BacktestRun[], family = "all"): BacktestRun[] {
  return runs
    .filter((r) => family === "all" || r.family === family)
    .map((r) => ({ r, s: headline(r).stats?.sharpe ?? Number.NEGATIVE_INFINITY }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.r);
}

/** "단기 MA 50 · 장기 MA 200" — 끈 필터는 뺀다 */
export function paramText(params: Record<string, number>): string {
  return Object.entries(params)
    .filter(([k, v]) => !(FILTER_KEYS.includes(k) && v === 0))
    .map(([k, v]) => `${PARAM_LABELS[k] ?? k} ${formatParam(k, v)}`)
    .join(" · ");
}

function formatParam(key: string, value: number): string {
  if (key === "obv_up" || key === "above_sma200" || key === "abs_mom" || key === "inv_vol") return "켬";
  return Number.isInteger(value) ? String(value) : value.toString();
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${v > 0 ? "+" : ""}${(v * 100).toFixed(digits)}%`;
}

/** 노출처럼 비율 그 자체를 나타내는 값 — 부호 없이 */
export function fmtPctPlain(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${(v * 100).toFixed(digits)}%`;
}

export function fmtSharpe(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
}

export function fmtDate(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "-";
}

/** 전략·벤치마크 곡선을 날짜 기준으로 맞춘다 — 한쪽에 없는 날은 null (선 끊김). [date, nav] 꼴이 아닌 항목은 무시한다 */
export function alignSeries(
  a: [string, number][],
  b: [string, number][],
): { dates: string[]; a: (number | null)[]; b: (number | null)[] } {
  const toMap = (points: [string, number][]) =>
    new Map(
      points.filter((p): p is [string, number] => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[1])),
    );
  const mapB = toMap(b);
  const mapA = toMap(a);
  const dates = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();
  return {
    dates,
    a: dates.map((d) => mapA.get(d) ?? null),
    b: dates.map((d) => mapB.get(d) ?? null),
  };
}

/** 점이 max 를 넘으면 균등 간격으로 줄인다 (양끝은 항상 남김) */
export function downsample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const out: T[] = [];
  const last = items.length - 1;
  for (let i = 0; i < max; i++) {
    out.push(items[Math.round((i * last) / (max - 1))]);
  }
  return out;
}

/** 로그 축 눈금 — 1배 기준 2배 간격 (0.5x, 1x, 2x, 4x…) */
export function logTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let e = -3; e <= 12; e++) {
    const v = 2 ** e;
    if (v >= min && v <= max) ticks.push(v);
  }
  if (ticks.length === 0) ticks.push(1);
  return ticks;
}

export type EquityChart = {
  pathA: string;
  pathB: string;
  xTicks: { x: number; label: string }[];
  yTicks: { y: number; label: string }[];
  points: { date: string; a: number | null; b: number | null; x: number }[];
  /** NAV → y 좌표 (호버 마커용) */
  yOf: (nav: number) => number;
};

/** 로그 축 에쿼티 차트 계산 — a 전략, b 단순 보유 */
export function equityChart(
  dates: string[],
  a: (number | null)[],
  b: (number | null)[],
  width = 800,
  height = 300,
): EquityChart {
  const pad = { top: 12, right: 16, bottom: 24, left: 48 };
  const w = width - pad.left - pad.right;
  const h = height - pad.top - pad.bottom;
  const values = [...a, ...b].filter((v): v is number => v != null && v > 0);
  const lo = values.length ? Math.log2(Math.min(...values)) : 0;
  const hi = values.length ? Math.log2(Math.max(...values)) : 1;
  const span = hi - lo || 1;
  const x = (i: number) => pad.left + (dates.length > 1 ? (i * w) / (dates.length - 1) : 0);
  const y = (v: number) => pad.top + ((hi - Math.log2(v)) / span) * h;
  const ticks = logTicks(2 ** lo, 2 ** hi);
  // x축 눈금은 해가 바뀌는 첫 날 — 날짜가 yyyy-mm-dd 가 아니면 눈금을 생략한다
  const years = new Map<number, number>();
  dates.forEach((d, i) => {
    const yr = Number(d.slice(0, 4));
    if (/^\d{4}/.test(d) && !years.has(yr)) years.set(yr, i);
  });
  return {
    pathA: linePath(a, x, y),
    pathB: linePath(b, x, y),
    xTicks: [...years.entries()].map(([yr, i]) => ({ x: x(i), label: String(yr) })),
    yTicks: ticks.map((t) => ({ y: y(t), label: `${t}x` })),
    points: dates.map((date, i) => ({ date, a: a[i], b: b[i], x: x(i) })),
    yOf: y,
  };
}
