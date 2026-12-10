"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Dist, ShortBucketRow, ShortCell, ShortNow, XsecRow } from "../types";
import { SVOL_LABEL, TONE_BAR, TONE_TEXT, fmtPct, fmtProb, shortTone } from "../lib/format";

/** P(+) 크게 + 아래에 중앙값·p10. 표본이 없으면 숫자 대신 그렇게 쓴다(0% 처럼 보이지 않게) */
function PupCell({ d }: { d: Dist | null | undefined }) {
  if (!d || !d.n) {
    return <TableCell className="text-right text-muted-foreground">표본 없음</TableCell>;
  }
  return (
    <TableCell className="text-right align-top">
      <div className={`font-medium tabular-nums ${TONE_TEXT[shortTone(d.pup)]}`}>{fmtProb(d.pup)}</div>
      <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
        중앙값 {fmtPct(d.median)} · p10 {fmtPct(d.p10, 0)}
      </div>
    </TableCell>
  );
}

type Col = { key: "d1" | "d5" | "d21"; label: string };

/** 조건부 표 하나. current 와 bucket 이 같은 행이 "지금" */
export function ShortTable({
  title,
  note,
  rows,
  cols,
  current,
}: {
  title: string;
  note: string;
  rows: ShortBucketRow[] | undefined;
  cols: Col[];
  current: string | null;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>조건</TableHead>
              {cols.map((c) => (
                <TableHead key={c.key} className="text-right">
                  다음 {c.label}
                </TableHead>
              ))}
              <TableHead className="text-right">n</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(rows ?? []).map((r) => {
              const isNow = current != null && r.bucket === current;
              const n = r[cols[0].key]?.n ?? 0;
              return (
                <TableRow key={r.bucket} className={isNow ? "bg-primary/10" : undefined} aria-current={isNow ? "true" : undefined}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {r.bucket}
                    {isNow && (
                      <Badge className="ml-2" variant="secondary">
                        지금
                      </Badge>
                    )}
                  </TableCell>
                  {cols.map((c) => (
                    <PupCell key={c.key} d={r[c.key]} />
                  ))}
                  <TableCell className="text-right text-xs text-muted-foreground tabular-nums">{n > 0 ? n.toLocaleString() : "-"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/** 단기 기본: 자산 × 지평(1일~42일). 칸 안 P(+) / 중앙값 */
const BASE_HORIZONS: [string, string][] = [
  ["1", "1일"],
  ["2", "2일"],
  ["5", "5일(1주)"],
  ["10", "10일(2주)"],
  ["21", "21일(1개월)"],
  ["42", "42일(2개월)"],
];

export function ShortBaseTable({ base, tickers }: { base: Record<string, Record<string, Dist>> | undefined; tickers: string[] }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">기본 — 아무 조건 없이 N거래일 뒤 (P(+) / 중앙값 수익률)</CardTitle>
        <p className="text-xs text-muted-foreground">전체 역사 기준. 아래 조건부 표의 숫자가 이 기본보다 얼마나 벌어지는지가 그 조건의 정보량이다.</p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>자산</TableHead>
              {BASE_HORIZONS.map(([h, label]) => (
                <TableHead key={h} className="text-right">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickers.map((t) => (
              <TableRow key={t}>
                <TableCell className="font-medium">{t}</TableCell>
                {BASE_HORIZONS.map(([h]) => {
                  const d = base?.[t]?.[h];
                  return (
                    <TableCell key={h} className="text-right align-top">
                      <div className={`font-medium tabular-nums ${TONE_TEXT[shortTone(d?.pup)]}`}>{fmtProb(d?.pup)}</div>
                      <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">{fmtPct(d?.median)}</div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

const VOLS = ["low", "mid", "high"] as const;

/** 단기 상태 6칸(20일선 위/아래 × 10일 변동성 순위) — 지금 칸 강조 */
export function ShortGrid({ cells, now }: { cells: ShortCell[] | undefined; now: ShortNow | undefined }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">단기 상태 6칸 → 5일(1주)·21일(1개월) 뒤</CardTitle>
        <p className="text-xs text-muted-foreground">
          20일선 위/아래 × 지난 10일 변동성의 1년 내 순위. 칸 안 위는 5일(P(+)·중앙값), 아래는 21일(P(+)·중앙값). 종목 카드의 큰 숫자가 여기서 나온다.
        </p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>20일선</TableHead>
              {VOLS.map((v) => (
                <TableHead key={v} className="text-right">
                  변동성 {SVOL_LABEL[v]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {[true, false].map((above) => (
              <TableRow key={String(above)}>
                <TableCell className="font-medium">{above ? "위" : "아래"}</TableCell>
                {VOLS.map((v) => {
                  const c = cells?.find((x) => x.above20 === above && x.svol === v);
                  const isNow = now != null && now.above20 === above && now.svol === v;
                  return (
                    <TableCell key={v} className="text-right align-top" aria-current={isNow ? "true" : undefined}>
                      <div className={`rounded-md p-1.5 ${isNow ? "bg-primary/10" : ""}`}>
                        <div className={`text-sm font-medium tabular-nums ${TONE_TEXT[shortTone(c?.d5?.pup)]}`}>
                          5일 {fmtProb(c?.d5?.pup)}
                          {isNow && (
                            <Badge className="ml-2" variant="secondary">
                              지금
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">중앙값 {fmtPct(c?.d5?.median)}</div>
                        <div className={`text-xs font-medium tabular-nums ${TONE_TEXT[shortTone(c?.d21?.pup)]}`}>21일 {fmtProb(c?.d21?.pup)}</div>
                        <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">중앙값 {fmtPct(c?.d21?.median)}</div>
                      </div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/** 나스닥100 종목 패널 — 전일 수익률 구간 → 다음 날 상승 확률. 막대는 50% 를 가운데 두고 벗어난 만큼 */
export function XsecTable({ rows }: { rows: XsecRow[] | undefined }) {
  const maxDev = Math.max(0.05, ...(rows ?? []).map((r) => Math.abs((r.pup1 ?? 0.5) - 0.5)));
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">종목 패널 — 전일 수익률 구간 → 다음 날 상승 확률</CardTitle>
        <p className="text-xs text-muted-foreground">
          나스닥100 종목을 전부 합친 표(종목·날짜). ETF 하나의 역사보다 표본이 수십 배 많아서 1%p 차이도 통계적으로는 실제다 — 다만 경제적으로는 작다.
        </p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>전일 수익률</TableHead>
              <TableHead className="w-[40%]">다음 날 P(+) — 50% 가운데</TableHead>
              <TableHead className="text-right">다음 날 평균</TableHead>
              <TableHead className="text-right">n(종목·날짜)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(rows ?? []).map((r) => {
              const p = r.pup1;
              const dev = p == null ? 0 : (p - 0.5) / (maxDev * 2);
              return (
                <TableRow key={r.bucket}>
                  <TableCell className="whitespace-nowrap font-medium">{r.bucket}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className={`w-10 shrink-0 text-right font-medium tabular-nums ${TONE_TEXT[shortTone(p)]}`}>{fmtProb(p)}</span>
                      <div className="relative h-2 flex-1 overflow-hidden rounded bg-muted" aria-hidden>
                        <div className="absolute inset-y-0 left-1/2 w-px bg-foreground/50" />
                        <div
                          className={`absolute inset-y-0 rounded ${TONE_BAR[shortTone(p)]}`}
                          style={{
                            left: `${dev >= 0 ? 50 : 50 + dev * 100}%`,
                            width: `${Math.min(50, Math.abs(dev) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${(r.mean1 ?? 0) > 0 ? "text-foreground" : "text-muted-foreground"}`}>{fmtPct(r.mean1, 2)}</TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular-nums">{r.n.toLocaleString()}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
