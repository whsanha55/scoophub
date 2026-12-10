// 대시보드 순수 로직 — 서식·상태 칸 찾기·분포 막대 좌표 (node test 가 그대로 가져다 쓴다: @/ 별칭·enum 금지)
import type { Cell, Dist, NowRow, RecoverRow, Regime } from "../types";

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
