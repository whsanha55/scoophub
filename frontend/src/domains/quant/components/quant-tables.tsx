"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Cell, EraRow, RecoverRow, Regime } from "../types";
import { TONE_BAR, TONE_TEXT, fmtPct, fmtProb, orderedCells, pupTone, REGIME_LABEL, RECOVER_BUCKETS, RECOVER_COLS } from "../lib/format";

/** 확률 막대 — 색과 숫자를 함께(색만으로 알리지 않음) */
function ProbCell({ v }: { v: number | null | undefined }) {
  const tone = pupTone(v);
  return (
    <TableCell className="whitespace-nowrap">
      <div className="flex items-center justify-end gap-2">
        <span className={`inline-block h-2 w-10 shrink-0 overflow-hidden rounded bg-muted`}>
          <span className={`block h-full ${TONE_BAR[tone]}`} style={{ width: `${Math.round((v ?? 0) * 100)}%` }} />
        </span>
        <span className={`w-9 text-right font-medium tabular-nums ${TONE_TEXT[tone]}`}>{fmtProb(v)}</span>
      </div>
    </TableCell>
  );
}

/** 낙폭 구간별 전고점 회복 확률 — 지금 구간 행을 표시 */
export function RecoverTable({ rows, current }: { rows: RecoverRow[] | undefined; current: string | null }) {
  const ordered = RECOVER_BUCKETS.map((b) => rows?.find((r) => r.bucket === b) ?? { bucket: b, p63: null, p126: null, p252: null, n: null });
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>1년 고가 대비</TableHead>
          {RECOVER_COLS.map((c) => (
            <TableHead key={c.key} className="text-right">
              {c.label} 안
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {ordered.map((r) => {
          const isNow = r.bucket === current;
          return (
            <TableRow key={r.bucket} data-state={isNow ? "selected" : undefined}>
              <TableCell className="whitespace-nowrap font-medium">
                {r.bucket}
                {isNow && <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">지금</span>}
              </TableCell>
              {RECOVER_COLS.map((c) => (
                <ProbCell key={c.key} v={r[c.key]} />
              ))}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** 200일선 위/아래 × 변동성 국면 6칸 → 3개월 뒤(P(+)·중앙값·p10·n). 지금 칸 표시. p90 는 카드 쪽에 있다 */
export function CellTable({ cells, current }: { cells: Cell[] | undefined; current: Cell | null }) {
  const regimes: Regime[] = ["low", "mid", "high"];
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>상태</TableHead>
          <TableHead className="text-right">P(+)</TableHead>
          <TableHead className="text-right">중앙값</TableHead>
          <TableHead className="text-right">p10</TableHead>
          <TableHead className="text-right">n</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {orderedCells(cells, regimes).map((c) => {
          const isNow = current?.above === c.above && current?.regime === c.regime;
          return (
            <TableRow key={`${c.above}-${c.regime}`} data-state={isNow ? "selected" : undefined}>
              <TableCell className="whitespace-nowrap">
                200일선 {c.above ? "위" : "아래"} · {REGIME_LABEL[c.regime]}
                {isNow && <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">지금</span>}
              </TableCell>
              <ProbCell v={c.pup} />
              <TableCell className="text-right tabular-nums">{fmtPct(c.median)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtPct(c.p10)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{c.n.toLocaleString()}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** 시대별 — 200일선 위/아래에서 3개월 뒤 P(+). 시대마다 값이 크게 달라진다 */
export function EraTable({ rows }: { rows: EraRow[] | undefined }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>시대</TableHead>
          <TableHead className="text-right">200일선 위</TableHead>
          <TableHead className="text-right">아래</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {(rows ?? []).map((r) => (
          <TableRow key={r.era}>
            <TableCell className="whitespace-nowrap font-medium">{r.era}</TableCell>
            <ProbCell v={r.above?.pup} />
            <ProbCell v={r.below?.pup} />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
