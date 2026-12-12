// 대시보드 순수 로직 — 서식·상태 칸 찾기·분포 막대 좌표 (node test 가 그대로 가져다 쓴다: @/ 별칭·enum 금지)
import type { Cell, Dist, EvStat, FcRow, NowRow, RecoverRow, Regime, TodaySignal } from "../types";

export type Tone = "high" | "neutral" | "warn" | "bad";

export const REGIME_LABEL: Record<Regime, string> = { low: "변동성 낮음", mid: "변동성 보통", high: "변동성 높음", na: "변동성 —" };

export const RECOVER_BUCKETS = ["−30% 이하", "−30~−15%", "−15~−5%", "−5% 이내"];

/** P(+) 의 색 등급 — 색만으로 알리지 않도록 숫자는 항상 함께 찍는다 */
export function pupTone(p: number | null | undefined): Tone {
  if (p == null || Number.isNaN(p)) return "neutral";
  if (p >= 0.75) return "high";
  if (p >= 0.6) return "neutral";
  if (p >= 0.45) return "warn";
  return "bad";
}

export const TONE_TEXT: Record<Tone, string> = {
  high: "text-emerald-600 dark:text-emerald-400",
  neutral: "text-foreground",
  warn: "text-amber-600 dark:text-amber-400",
  bad: "text-destructive",
};

export const TONE_BAR: Record<Tone, string> = {
  high: "bg-emerald-500",
  neutral: "bg-primary",
  warn: "bg-amber-500",
  bad: "bg-destructive",
};

/** +12.3% / −4.5% — 부호 있는 퍼센트 */
export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${v > 0 ? "+" : ""}${(v * 100).toFixed(digits)}%`;
}

/** 63% — 비율(확률) */
export function fmtProb(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${Math.round(v * 100)}%`;
}

export function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v == null || Number.isNaN(v)) return "-";
  return v.toFixed(digits);
}

/** 지금 상태와 같은 칸(200일선 위/아래 × 변동성 국면) */
export function currentCell(row: NowRow, cells: Cell[] | undefined): Cell | null {
  if (!cells) return null;
  return cells.find((c) => c.above === row.above200 && c.regime === row.regime) ?? null;
}

/** 회복 확률 표에서 지금 낙폭 구간에 해당하는 행 */
export function currentRecover(rows: RecoverRow[] | undefined, bucket: string | null): RecoverRow | null {
  if (!rows || !bucket) return null;
  return rows.find((r) => r.bucket === bucket) ?? null;
}

export type RangeBar = { zero: number; x10: number; xm: number; x90: number; x25: number; x75: number };

/** 분포 막대: 0 을 가운데 두고 p10~p90 을 대칭 눈금으로. 반환값은 0~100 백분율 좌표 */
export function rangeBar(d: Dist): RangeBar | null {
  if (!d) return null;
  const scale = Math.max(Math.abs(d.p10), Math.abs(d.p90), 0.001);
  const x = (v: number) => 50 + (v / scale) * 50;
  return { zero: 50, x10: x(d.p10), xm: x(d.median), x90: x(d.p90), x25: x(d.p25), x75: x(d.p75) };
}

/** 회복 확률 열 이름 — 데이터 키(p63/p126/p252) 와 표 머리글을 잇는다 */
export const RECOVER_COLS = [
  { key: "p63", label: "3개월" },
  { key: "p126", label: "6개월" },
  { key: "p252", label: "1년" },
] as const;

/** 200일선 위/아래 × 변동성 국면 6칸을 표 순서로 정렬 */
export function orderedCells(cells: Cell[] | undefined, regimes: Regime[]): Cell[] {
  const order = (c: Cell) => (c.above ? 0 : 1) * 10 + regimes.indexOf(c.regime);
  return [...(cells ?? [])].sort((a, b) => order(a) - order(b));
}

/** 생성 시각 ISO 를 "MM/DD HH:MM" 로 */
export function fmtGenerated(iso: string | undefined): string {
  if (!iso) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[3]} ${m[4]}:${m[5]}` : iso;
}

// ── 단기(일·주 단위): 구간 이름은 분석 스크립트의 것과 글자 하나까지 같아야 "지금" 행을 찾는다 ──
export const PREV_BUCKETS = ["≤−3%", "−3~−1%", "−1~0%", "0~+1%", "+1~+3%", "≥+3%"];
export const WEEK_BUCKETS = ["≤−5%", "−5~−2%", "−2~0%", "0~+2%", "+2~+5%", "≥+5%"];
export const STREAK_BUCKETS = ["없음(상승·보합)", "1일", "2일", "3~4일", "5일 이상"];
export const RSI2_BUCKETS = ["<10", "10~30", "30~70", "70~90", ">90"];
export const RSI14_BUCKETS = ["<30", "30~40", "40~60", "60~70", ">70"];
export const VIX_BUCKETS = ["<15", "15~20", "20~30", "≥30"];
export const VIXCHG_BUCKETS = ["≤−10%", "−10~0%", "0~+10%", "≥+10%"];
export const DOW_LABELS = ["월", "화", "수", "목", "금"];
export const SVOL_LABEL: Record<string, string> = { low: "낮음", mid: "보통", high: "높음" };

/** 구간 이름. cuts 는 labels[1..] 의 하한(경계 포함) — 분석 스크립트의 pd.cut(right=False) 과 같은 규칙 */
export function band(v: number | null | undefined, cuts: number[], labels: string[]): string | null {
  if (v == null || Number.isNaN(v)) return null;
  let i = 0;
  while (i < cuts.length && v >= cuts[i]) i++;
  return labels[i] ?? null;
}

export const prevBucket = (v: number | null | undefined) => band(v, [-0.03, -0.01, 0, 0.01, 0.03], PREV_BUCKETS);
export const weekBucket = (v: number | null | undefined) => band(v, [-0.05, -0.02, 0, 0.02, 0.05], WEEK_BUCKETS);
export const rsi2Bucket = (v: number | null | undefined) => band(v, [10, 30, 70, 90], RSI2_BUCKETS);
export const rsi14Bucket = (v: number | null | undefined) => band(v, [30, 40, 60, 70], RSI14_BUCKETS);
export const vixBucket = (v: number | null | undefined) => band(v, [15, 20, 30], VIX_BUCKETS);
export const vixChgBucket = (v: number | null | undefined) => band(v, [-0.1, 0, 0.1], VIXCHG_BUCKETS);

/** 연속 하락 일수 → 구간 이름 */
export function streakBucket(n: number | null | undefined): string | null {
  if (n == null || Number.isNaN(n)) return null;
  if (n <= 0) return STREAK_BUCKETS[0];
  if (n <= 2) return STREAK_BUCKETS[n];
  return n <= 4 ? STREAK_BUCKETS[3] : STREAK_BUCKETS[4];
}

/** 종목 카드의 연속 등락 칩 — 구간 이름이 아니라 실제 일수 */
export function streakLabel(down: number | null | undefined, up: number | null | undefined): string {
  if (down == null || up == null) return "-";
  if (down >= 1) return `${down}일 하락`;
  return up >= 2 ? `${up}일 상승` : "없음";
}

/** 기준일(YYYY-MM-DD) 의 요일 — 날짜만 있는 문자열은 UTC 로 읽는다(로컬 시간대에 따라 하루 밀리지 않게) */
export function dowLabel(asOf: string | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(asOf ?? "");
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return DOW_LABELS[d.getUTCDay() - 1] ?? null;
}

/** 단기(1~21일) P(+) 등급 — 50% 근처에 몰려 있어서 중장기 기준(75/60/45%) 을 쓰면 전부 한 색이 된다 */
export function shortTone(p: number | null | undefined): Tone {
  if (p == null || Number.isNaN(p)) return "neutral";
  if (p >= 0.62) return "high";
  if (p >= 0.54) return "neutral";
  if (p >= 0.46) return "warn";
  return "bad";
}

/** bucket 열이 지금 구간과 같은 행 */
export function matchRow<T extends { bucket: string }>(rows: T[] | undefined, bucket: string | null): T | null {
  if (!rows || !bucket) return null;
  return rows.find((r) => r.bucket === bucket) ?? null;
}

// ── 적중 검증(예측 → 기록 → 대조) ─────────────────────────────────────────
export const BASE_PREFIX = "기저율";
/** 검증의 기준이 되는 예측(누적 기저율) 이름 — forecast_eval.py 의 BASE_NAME 과 같아야 한다 */
export const BASE_NAME = "기저율 (과거 평균만)";

/** 스킬(+0.2%) — 기저율 예측 대비 Brier 개선 비율 */
export function fmtSkill(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "-";
  const r = (v * 100).toFixed(1);
  return Number(r) === 0 ? "0.0%" : `${Number(r) > 0 ? "+" : ""}${r}%`; // -0.04% 를 "-0.0%" 로 보이지 않게
}

export const isBaseName = (name: string) => name.startsWith(BASE_PREFIX);

/** 그날 예측의 적중 여부. 예측은 '50% 초과면 상승'으로 해석, 결과가 아직이면 null */
export function hitOf(p: number | null | undefined, y: number | null): "hit" | "miss" | null {
  if (p == null || Number.isNaN(p) || y == null) return null;
  return (p >= 0.5 ? 1 : 0) === y ? "hit" : "miss";
}

/** 한 지평의 요약 — 통과한 이론 수, 가장 나은 이론(기저율 제외), 기저율보다 적중률이 높은 이론 수 */
export function summarizeFc(rows: FcRow[] | undefined): { total: number; robust: number; best: FcRow | null; accWins: number; base: FcRow | null } {
  const non = (rows ?? []).filter((r) => !isBaseName(r.name));
  const best = non.length ? [...non].sort((a, b) => b.skill - a.skill)[0] : null;
  const base = (rows ?? []).find((r) => r.name.startsWith(BASE_PREFIX) && !r.name.includes("창")) ?? null;
  return { total: non.length, robust: non.filter((r) => r.robust).length, best, accWins: non.filter((r) => base && r.acc > base.acc).length, base };
}

// ── 일일 리포트 ────────────────────────────────────────────────────────────
/** 저평가(가격 기준) 조건 충족 수 → 판정 문구·색. 기준은 daily_report.py 와 같다(3개 이상 저평가, 2개 중립) */
export function verdictOf(score: number): { label: string; tone: Tone; cls: string } {
  if (score >= 3) return { label: "저평가 구간", tone: "high", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" };
  if (score === 2) return { label: "중립", tone: "warn", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
  return { label: "저평가 아님", tone: "neutral", cls: "bg-muted text-foreground" };
}

/** 가격(목표가·손절가) — 자릿수는 가격 크기에 맞춘다 */
export function fmtPrice(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "-";
  return v >= 1000 ? v.toFixed(0) : v >= 100 ? v.toFixed(1) : v.toFixed(2);
}

/** 이벤트 백테스트 칸의 색 — 평소와 '유의하게' 다를 때만 색을 칠한다(|z| ≥ 2). 나머지는 보통 글자색 */
export function eventTone(s: EvStat): Tone {
  if (!s || Math.abs(s.z) < 2) return "neutral";
  return s.pup > s.base_pup ? "high" : "bad";
}

// ── 옵션 시계판 ────────────────────────────────────────────────────────────
/** VIX/VIX3M 기간 구조 — 1 초과면 단기 변동성이 장기보다 높다(공포가 앞에 몰림) */
export function termLabel(term: number | null | undefined): string {
  if (term == null || Number.isNaN(term)) return "-";
  return term > 1 ? "역전" : "정상";
}

/** 내재변동성 − 실현변동성(%p). 양수면 옵션이 최근 움직임보다 비싸다 */
export function ivMinusReal(iv: number | null | undefined, real: number | null | undefined): number | null {
  if (iv == null || real == null || Number.isNaN(iv) || Number.isNaN(real)) return null;
  return iv - real;
}

/** 장기 추세 판정 문구의 색 — daily_report.py 의 4분류(장기 상승 / 장기 상승 · 약화 / 장기 약세 · 초기 / 장기 약세) */
export function longTone(verdict: string | undefined | null): Tone {
  if (!verdict) return "neutral";
  if (verdict.startsWith("장기 상승")) return "high";
  if (verdict.startsWith("장기 약세")) return "bad";
  return "neutral";
}

// ── 커뮤니티 전략: 오늘 발동 규칙 ────────────────────────────────────────────
export type RuleStatus = { key: "rsi2" | "dip" | "ibs"; name: string; active: boolean; note: string };

/** 오늘 값으로 규칙별 발동 여부. 조건은 community_strategies.py 와 같다 — RSI(2)·급락 매수는 200일선 위에서만, IBS 는 200일선 조건 없음 */
export function ruleStatus(x: TodaySignal | null | undefined): RuleStatus[] {
  if (!x) return [];
  const up = x.above200;
  const r2 = `RSI(2) ${x.rsi2.toFixed(1)}`;
  const ib = `IBS ${x.ibs.toFixed(2)}`;
  return [
    { key: "rsi2", name: "커너스 RSI(2)", active: up && x.rsi2 < 10, note: up ? `${r2} · 발동 기준 10 미만` : `${r2} · 200일선 아래라 대기` },
    { key: "dip", name: "급락 매수(3중 하나)", active: up && (x.rsi2 < 10 || x.ibs < 0.2 || x.down3), note: up ? `${r2} · ${ib} · 3일 연속 하락 ${x.down3 ? "예" : "아니오"}` : `200일선 아래라 대기` },
    { key: "ibs", name: "IBS 평균회귀", active: x.ibs_entry, note: x.ibs_entry ? `${ib} · 종가가 10일 최고가 − 2.5×평균 범위 아래` : `${ib} · 대기` },
  ];
}

// ── 4시간 콤보 등급 ────────────────────────────────────────────────────────
/** 탐색·검증 양쪽 표본이 40건 이상이고 둘 다 65% 이상이면 "안정형", 표본이 작으면 "표본 작음", 그 밖은 "참고" */
export function comboGrade(e: { n: number; win: number } | null | undefined, v: { n: number; win: number } | null | undefined): "안정형" | "표본 작음" | "참고" {
  if (!e || !v) return "참고";
  if (e.n < 40 || v.n < 40) return "표본 작음";
  return Math.min(e.win, v.win) >= 0.65 ? "안정형" : "참고";
}

export function comboGradeTone(g: "안정형" | "표본 작음" | "참고"): Tone {
  return g === "안정형" ? "high" : g === "표본 작음" ? "warn" : "neutral";
}

// ── 시그마 레인지 방향 ─────────────────────────────────────────────────────
/** 먼저 닿는 쪽 확률 차가 5%p 이상일 때만 방향을 부른다 — 그 밖은 "중립" */
export function rangeDirection(fu: number, fd: number, gap = 0.05): "상단 먼저" | "하단 먼저" | "중립" {
  if (fu - fd >= gap) return "상단 먼저";
  if (fd - fu >= gap) return "하단 먼저";
  return "중립";
}

/** 도달 확률 3개(상·하·없음)가 합이 1이 되는지 — 데이터가 깨졌는지 가린다 */
export function touchPartsOk(fu: number, fd: number, fn: number): boolean {
  return Math.abs(fu + fd + fn - 1) < 0.005 && fu >= 0 && fd >= 0 && fn >= 0;
}

/** 가산 모형의 예측 근거 이름 — `sigma_range.py` 의 ADD_SRC 와 글자까지 같아야 한다 */
export const SIGMA_ADD_SRC = "가산(내재/실현 비율)";
const SIGMA_SRC_SHORT: Record<string, string> = {
  무조건: "무조건",
  "변동성 구간": "변동성 구간",
  "변동성×추세": "변동성×추세",
  [SIGMA_ADD_SRC]: "가산 모형",
};
const SIGMA_TERC = ["낮음", "보통", "높음"];

/** 예측 근거 이름 짧게 — 스킬 줄에서 자리를 아낀다 */
export function sigmaSrcShort(src: string): string {
  return SIGMA_SRC_SHORT[src] ?? src;
}

/** 행마다 실제로 쓴 예측 근거 — "1일: 가산 모형 · 3일: 변동성×추세(n=744)" (칸 빈도일 때만 참조 건수) */
export function sigmaUsedList(rows: { N: number; src: string; ref_n: number }[]): string {
  return rows.map((r) => (r.src === SIGMA_ADD_SRC ? `${r.N}일: 가산 모형` : `${r.N}일: ${sigmaSrcShort(r.src)}(n=${r.ref_n})`)).join(" · ");
}

/** 가산 효과(로짓) 하나를 말로 — ±0.05 안은 사실상 칸 빈도와 같다 */
export function sigmaDeltaWord(d: number): string {
  if (d <= -0.05) return "덜 닿음";
  if (d >= 0.05) return "더 닿음";
  return "거의 그대로";
}

/** 가산 모형 행의 오늘 상태 설명 — 비율·3분위·오늘 3분위의 효과 방향·걸어가며 스킬 비교. add 가 없으면 null */
export function sigmaAddNote(
  a: { ratio: number; terc: number; delta_up: number[]; delta_dn: number[]; skill_add: number[]; skill_cur: number[] } | null | undefined,
): string | null {
  if (!a) return null;
  const du = a.delta_up?.[a.terc];
  const dd = a.delta_dn?.[a.terc];
  const shift = du == null || dd == null ? "" : ` → 상단 ${sigmaDeltaWord(du)} · 하단 ${sigmaDeltaWord(dd)}`;
  return `오늘 내재/실현 변동성 비율 ${a.ratio.toFixed(2)}배(3분위 ${SIGMA_TERC[a.terc] ?? "?"})${shift} · 걸어가며 스킬 상/하 ${fmtSkill(a.skill_add[0])}/${fmtSkill(a.skill_add[1])} vs 칸 빈도 ${fmtSkill(a.skill_cur[0])}/${fmtSkill(a.skill_cur[1])}`;
}

/** 로짓에 β·x 만큼 더한 확률 — `sigma_range.py` 의 `_sigmoid(_logit(p) + β·x)` 와 같은 식 */
export function sigmaLogitShift(p: number, beta: number, x: number): number {
  return 1 / (1 + Math.exp(-(Math.log(p / (1 - p)) + beta * x)));
}

type SigmaAhLike = {
  bar: string;
  x: number | null;
  ah: number | null;
  why: string;
  live: boolean;
  new: boolean;
  skill_ah: number[];
  skill_add: number[];
  beta: number[];
  eligible: boolean;
  applied: boolean;
  p_up?: number;
  p_dn?: number;
  error?: string;
};

/** 시간외 층(1일 행)의 설명 — 쓴 봉·시간외 수익률·x·(반영 시) 상·하단 확률·걸어가며 스킬 비교·상태.
 * 발행 확률은 백엔드가 낸 `ah.p_up/p_dn` 을 쓰고, 없으면(이미 발행된 날처럼 자격이 없어 내지 않은 경우) 같은 식으로 미리보기를 계산해 '반영 시'라고 밝힌다. ah 가 없으면 null */
export function sigmaAhNote(a: SigmaAhLike | null | undefined, pUp: number, pDn: number): string | null {
  if (!a) return null;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  if (a.error) return `시간외 층 — 미적용: ${a.error}`;
  if (a.x == null) return `시간외 층 — 미적용: ${a.why || "당일 시간외 봉 없음"}`;
  const pu = a.p_up ?? sigmaLogitShift(pUp, a.beta?.[0] ?? 0, a.x);
  const pd = a.p_dn ?? sigmaLogitShift(pDn, a.beta?.[1] ?? 0, a.x);
  const state = a.applied ? "사용 중" : a.live ? "미적용" : "그림자 — 아직 발행 확률에 반영하지 않음";
  const why = a.applied ? "" : a.new ? (a.eligible ? "" : " · 자격 없음(게이트 미통과)") : " · 이미 발행된 날이라 확률 고정";
  const prob = a.applied ? `1일 상단 ${pct(pu)} · 하단 ${pct(pd)}(층 반영)` : `반영 시 1일 상단 ${pct(pUp)} → ${pct(pu)} · 하단 ${pct(pDn)} → ${pct(pd)}`;
  const ret = a.ah == null ? "" : `시간외 수익률 ${a.ah >= 0 ? "+" : ""}${(a.ah * 100).toFixed(2)}% = `;
  return `시간외 층(${state}): ${a.bar} ET 봉 ${ret}x ${a.x >= 0 ? "+" : ""}${a.x.toFixed(2)}σ → ${prob} · 걸어가며 스킬 상/하 ${fmtSkill(a.skill_ah?.[0])}/${fmtSkill(a.skill_ah?.[1])} vs 가산 모형 ${fmtSkill(a.skill_add?.[0])}/${fmtSkill(a.skill_add?.[1])}${why}`;
}
