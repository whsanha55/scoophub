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

/** 단기 조건부 표의 한 행 — d1/d5/d21 = N거래일 뒤 분포 */
export type ShortBucketRow = { bucket: string; d1?: Dist; d5?: Dist; d21?: Dist };

export type ShortCell = { above20: boolean; svol: string; d5: Dist; d21: Dist };

export type ShortNow = {
  r1: number | null;
  mom5: number | null;
  mom21: number | null;
  down_streak: number;
  up_streak: number;
  rsi2: number | null;
  rsi14: number | null;
  above20: boolean;
  svol: string;
  /** 지난 10일 변동성의 1년 내 순위 */
  vol10pct: number | null;
  vix: number | null;
  vix_chg: number | null;
  prev_bucket: string | null;
  cell1: Dist;
  cell5: Dist;
  cell21: Dist;
  prev1: Dist;
};

/** 나스닥100 종목 패널: 전일 수익률 구간 → 다음 날 상승 확률 */
export type XsecRow = { bucket: string; pup1: number | null; mean1: number | null; n: number };

/** 단기(일·주 단위) 분석 — 키는 전부 티커 */
export type Short = {
  base: Record<string, Record<string, Dist>>;
  prev: Record<string, ShortBucketRow[]>;
  week: Record<string, ShortBucketRow[]>;
  streak: Record<string, ShortBucketRow[]>;
  rsi2: Record<string, ShortBucketRow[]>;
  rsi14: Record<string, ShortBucketRow[]>;
  cells: Record<string, ShortCell[]>;
  dow: Record<string, { dow: string; d1: Dist; d5: Dist }[]>;
  vix: Record<string, ShortBucketRow[]>;
  vixchg: Record<string, ShortBucketRow[]>;
  xsec_prev: XsecRow[];
  now: Record<string, ShortNow>;
};

/** 적중 검증 표의 한 행 — 스킬은 '기저율(과거 평균만) 예측' 대비 Brier 개선 비율(0 = 같음) */
export type FcRow = {
  name: string;
  n: number;
  skill: number;
  skill_lo: number | null;
  skill_hi: number | null;
  /** 방향 적중률(P>50% → 상승) 과 그 기간 기저율 예측의 적중률 */
  acc: number;
  acc_base: number;
  hi_n: number;
  hi_hit: number | null;
  lo_n: number;
  lo_hit: number | null;
  ret_call: number | null;
  ret_all: number;
  skill_h1: number | null;
  skill_h2: number | null;
  skill_recent: number | null;
  /** 스킬 구간이 0 을 넘고 전반·후반·다른 종목에서도 같은 부호 */
  robust: boolean;
};

/** 하루의 예측 기록 — 이론 이름열은 동적 키 */
export type FcLogRow = { date: string; y: number | null; ret: number | null; [theory: string]: string | number | null };

export type Forecast = {
  start: string;
  end: string;
  generated_at: string;
  params: Record<string, number>;
  tickers: Record<
    string,
    {
      base_rate: Record<string, number>;
      cur: Record<string, Record<string, number | null>>;
      rows: Record<string, FcRow[]>;
      logs: Record<string, FcLogRow[]>;
      best: Record<string, string | null>;
    }
  >;
};

/** 일일 리포트(daily_report.py) — 같은 상태였던 날들의 N일 뒤 수익률 분포 */
export type ReportDist = { n: number; mean: number; median: number; p10: number; p25: number; p75: number; p90: number; pup: number } | null;

/** 같은 상태 날들의 실제 경로에서 목표·손절에 닿은 비율 */
export type Reach = { n: number; target_any: number; stop_any: number; target_first: number; stop_first: number } | null;

/** 지평별 보기 한 장 — 장기 추세 · 중기 · 근시일 */
export type Horizon = {
  title: string;
  verdict: string;
  lines: string[];
  levels: { label: string; value: string; note?: string }[];
  summary?: string;
  detail?: string;
  levels_short?: string;
};

export type ReportTicker = {
  close: number;
  as_of: string;
  /** 저평가(가격 기준) 조건 충족 수 0~4 */
  score: number;
  verdict: string;
  checks: { name: string; short?: string; value: string; ok: boolean }[];
  /** 최근 2년 가격대의 위치(0=최저, 1=최고) */
  range_pos: number | null;
  range_label: string | null;
  state_label: string;
  short_label: string;
  reasons: string[];
  dist: Record<string, ReportDist>;
  short5: ReportDist;
  short21: ReportDist;
  recovery: { bucket: string; p63: number; p126: number; p252: number; n: number };
  target: null | {
    h: number;
    label: string;
    pup: number;
    median: number;
    n: number;
    target: number;
    target_pct: number;
    stop: number;
    stop_pct: number;
    rr: number;
    stop_n: number;
    reach: Record<string, Reach>;
    timing: string;
  };
  timing: string;
  reach_text: string;
  conclusion: string;
  signals: Record<string, SignalState | null>;
  signals_line: string;
  options?: Record<string, unknown> | null;
  options_line?: string;
  sizing?: unknown;
  horizons?: { long: Horizon; mid: Horizon; near: Horizon };
  /** 오늘 발동한 단기 규칙 요약(daily_report.py) */
  rules?: string[];
};

export type DailyReport = {
  generated_at: string;
  breadth: { n: number; sma50: number | null; sma200: number | null };
  tickers: Record<string, ReportTicker>;
};

/** 옵션 데이터(options_data.py) — 지수 예측력 검증 행 */
export type OptRow = {
  ticker: string;
  h: number;
  name: string;
  sel_skill: number | null;
  skill: number | null;
  lo95: number | null;
  hi95: number | null;
  acc: number;
  acc_base: number;
  up_n: number;
  up_hit: number | null;
  up_lift: number | null;
  dn_n: number;
  dn_hit: number | null;
  ret_call: number | null;
  ret_all: number;
  pup: number;
  pass: boolean;
};

export type OptChain = {
  ticker: string;
  spot: number;
  iv30: number;
  iv_dte: number[];
  skew: number;
  skew_dte: number;
  pcr_vol: number | null;
  pcr_oi: number | null;
  put5_ann: number | null;
  put5_strike: number;
  put5_dte: number;
  real20: number;
  date: string;
};

export type OptionsReport = {
  generated_at: string;
  rows: OptRow[];
  states: Record<
    string,
    {
      VIX: number;
      VIX3M: number;
      VIX9D: number;
      VVIX: number;
      SKEW: number;
      term: number;
      term9: number;
      vrp: number;
      as_of: string;
      pct3: Record<string, number | null>;
      chain?: OptChain | null;
    }
  >;
  snapshot_rows: number;
};

type Q = { mean: number; median: number; p10: number; p90: number };

export type StratMetrics = {
  cagr: number;
  vol: number;
  sharpe: number;
  mdd: number;
  worst12: number;
  avg_w: number;
  start: string;
  sharpe_diff: number;
  sharpe_diff_lo95: number | null;
  sharpe_diff_hi95: number | null;
};

export type SizingBacktest = {
  generated_at: string;
  tickers: Record<
    string,
    {
      sizing: Record<string, StratMetrics>;
      dca: Record<string, { mean: number; median: number; p10: number; lump_mean: number; lump_median: number; lump_p10: number; p_beat_lump: number; n: number }>;
      tranches: {
        n: number;
        lump: Q;
        tranche: Q;
        mdd_lump: Q;
        mdd_tranche: Q;
        ret6_lump: Q;
        ret6_tranche: Q;
        p_beat: number;
        p2_rate: number;
        p3_rate: number;
      };
    }
  >;
};

/** 커뮤니티 전략 검증(community_strategies.py) */
export type RuleMetrics = {
  n: number;
  win: number;
  avg: number;
  median: number;
  pf: number | null;
  worst: number;
  best: number;
  avg_win: number | null;
  avg_loss: number | null;
  hold: number;
} | null;

export type StratEntry = {
  desc: string;
  source: string;
  all: RuleMetrics;
  t: number | null;
  "~2009"?: RuleMetrics;
  "2010~17"?: RuleMetrics;
  "2018~"?: RuleMetrics;
  "최근 3년"?: RuleMetrics;
};

export type TodaySignal = { rsi2: number; ibs: number; above200: boolean; above5: boolean; down3: boolean; ibs_entry: boolean };

export type CommunityReport = {
  generated_at: string;
  as_of: string;
  tickers: Record<string, Record<string, StratEntry | Record<string, unknown>>>;
  today: Record<string, TodaySignal>;
  sources: Record<string, string>;
};

/** 4시간 보유 승률 콤보(combo_search.py) — 1시간·4시간·일봉 조건의 AND */
export type ComboHalf = { n: number; up: number; win: number; net: number; avg: number; med: number; cl: number; on: number; z: number | null } | null;

export type ComboRow = {
  name: string;
  parts: string[];
  keys: string[];
  e: ComboHalf;
  v: ComboHalf;
  a: ComboHalf;
  per: Record<string, { n: number; win: number | null }>;
  tbase: { e: number; v: number };
  lift_e: number | null;
  lift_v: number | null;
  now: Record<string, { active: boolean; parts: string[] }>;
  tr: { n: number; win: number; avg: number; pf: number | null; worst: number } | null;
};

export type ComboTrack = {
  name: string;
  fired: number;
  resolved: number;
  hits: number;
  hit: number | null;
  avg: number | null;
  f_fired: number;
  f_res: number;
  f_hits: number;
  last: string;
  today: { ticker: string; entry: string; ok: boolean }[];
};

export type ComboReport = {
  generated_at: string;
  as_of: Record<string, string>;
  last_bar: Record<string, string>;
  base: Record<string, number | { n: number; win: number }>;
  hold_hours: number;
  cost: number;
  split: string;
  target: number;
  z_req: number;
  tested: number;
  timing: ComboRow[];
  cands: ComboRow[];
  passed: ComboRow[];
  /** 표본은 작지만(양쪽 20건 미만~40건) 양쪽 구간 75% 이상 — "표본 작음" 등급 */
  small: ComboRow[];
  robust: ComboRow[];
  track: ComboTrack[];
  best_robust: ComboRow | null;
  best_single: ComboRow | null;
};

/** 가산 모형(연구 로그 2026-12-11 회차 5·6) — 변동성 구간×200일선 칸 빈도에 내재/실현 변동성 비율 3분위의 로짓 이동을 더한 도달 확률. 1일 행에만 들어온다 */
export type SigmaAdd = {
  n: number;
  n_train: number;
  /** 이번 행의 p_up·p_dn 을 바꿔 썼는가 — 걸어가며 스킬이 상·하 모두 > 0 이고 칸 빈도보다 커야 한다 */
  used: boolean;
  p_up: number;
  p_dn: number;
  /** 걸어가며 Brier 스킬(0~1) 상/하 — 가산 모형 / 같은 날짜로 계산한 현재 상태 */
  skill_add: [number, number];
  skill_cur: [number, number];
  /** 마지막 달에 추정된 3분위 효과(로짓) — 낮음·보통·높음 */
  delta_up: number[];
  delta_dn: number[];
  /** 오늘의 내재변동성² ÷ 직전 20일 실현분산 */
  ratio: number;
  terc: number;
};

/** 시간외 층(연구 로그 2026-12-13 회차 48·49) — 미국 정규장 종가 뒤 애프터마켓 수익률을 1일 가산 모형의 로짓에 더한 층. 1일 행에만 들어오고 나머지는 null.
 * live=false(그림자)인 동안 발행 확률은 바뀌지 않고 기록만 한다 */
export type SigmaAh = {
  /** 쓴 애프터마켓 60분 봉의 시작 시각(동부시) — 온전한 날 "18:00", 반일 "16:00" */
  bar: string;
  /** (애프터마켓 봉 종가 ÷ 조정 전 일봉 종가 − 1) ÷ 1일 밴드 폭, ±3으로 자름 — 없으면 null */
  x: number | null;
  /** 애프터마켓 수익률 자체(소수) */
  ah: number | null;
  /** x 가 없는 이유 */
  why: string;
  /** 참이면 자격 있는 날의 발행 확률에 층을 더한다 */
  live: boolean;
  /** 새 발행일인가 — 이미 발행된 날은 확률을 바꾸지 않는다 */
  new: boolean;
  n: number;
  n_pairs: number;
  /** 걸어가며 Brier 스킬(0~1) 상/하 — 시간외 층 / 같은 날짜의 가산 모형 */
  skill_ah: [number, number];
  skill_add: [number, number];
  /** 마지막 달에 추정된 β 상/하 */
  beta: [number, number];
  eligible: boolean;
  applied: boolean;
  /** 층을 더한 뒤의 확률 — 자격 있는 날에만 백엔드가 넣는다 */
  p_up?: number;
  p_dn?: number;
  error?: string;
};

/** 시그마 레인지 방향 예측(sigma_range.py) — N일 ±1σ 밴드·도달 확률·실제 도달 */
export type SigmaRow = {
  N: number;
  close: number;
  sig: number;
  upper: number;
  lower: number;
  up_pct: number;
  dn_pct: number;
  p_up: number;
  p_dn: number;
  src: string;
  ref_n: number;
  all_n: number;
  all_tu: number;
  all_td: number;
  same_n: number;
  same_tu: number | null;
  same_td: number | null;
  fu: number;
  fd: number;
  fn: number;
  eu: number;
  ei: number;
  ed: number;
  wf: Record<string, { up: number; dn: number; n: number }>;
  call: string;
  call_gap: number;
  /** 가산 모형 상세 — 1일(ADD_NS) 행에만 있고 나머지는 null */
  add: SigmaAdd | null;
  /** 시간외 층 상세 — 1일 행에만 있고 나머지는 null (옛 페이로드에는 키가 없다) */
  ah?: SigmaAh | null;
};

export type SigmaTrack = {
  issued: number;
  resolved: number;
  pred_up?: number;
  real_up?: number;
  pred_dn?: number;
  real_dn?: number;
  by_N?: Record<string, { n: number; pred_up: number; real_up: number; pred_dn: number; real_dn: number }>;
};

export type SigmaReport = {
  generated_at: string;
  ns: number[];
  theory_touch: number;
  theory_end: number;
  tickers: Record<string, {
    as_of: string;
    close: number;
    sig: number;
    vol_pct: number;
    vol_bucket: number;
    up200: boolean;
    rows: SigmaRow[];
    track: SigmaTrack;
  }>;
};

/** 시간축별 이벤트 백테스트(signals_tf.py) */
export type SignalState = {
  rsi14: number;
  above_sma20: boolean;
  macd_above_signal: boolean;
  macd_above_zero: boolean;
  last_event: string;
  last_event_at: string | null;
  last_event_bars_ago: number | null;
};

export type EvStat = null | {
  n: number;
  pup: number;
  median: number;
  mean: number;
  base_pup: number;
  base_mean: number;
  neff: number;
  z: number;
  pup_h1: number | null;
  pup_h2: number | null;
};

export type TfBlock = {
  label: string;
  bars: number;
  range: string;
  events: { name: string; h: Record<string, EvStat> }[];
  state: SignalState;
  state_now?: SignalState | null;
};

export type SignalsTf = { generated_at: string; tickers: Record<string, { tf: Record<string, TfBlock> }> };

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
  /** 단기(일·주) 분석 — 오래된 결과 파일에는 없을 수 있다 */
  short?: Short;
  /** 예측 기록·적중 검증(QQQ·SOXX) — forecast_eval.py */
  forecast?: Forecast | null;
  report?: DailyReport | null;
  signals?: SignalsTf | null;
  options?: OptionsReport | null;
  sizing?: SizingBacktest | null;
  community?: CommunityReport | null;
  combo4h?: ComboReport | null;
  sigrange?: SigmaReport | null;
};
