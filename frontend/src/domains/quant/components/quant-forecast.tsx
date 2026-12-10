"use client";

import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { FcLogRow, Forecast } from "../types";
import { BASE_NAME, TONE_TEXT, fmtPct, fmtProb, fmtSkill, hitOf, isBaseName, shortTone, summarizeFc } from "../lib/format";

const HORIZONS = [
  { key: "1", label: "1일 뒤" },
  { key: "5", label: "5일(1주) 뒤" },
  { key: "21", label: "21일(1개월) 뒤" },
] as const;

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Mark({ v }: { v: "hit" | "miss" | null }) {
  if (v === null) return <span className="text-muted-foreground">진행 중</span>;
  return <span className={v === "hit" ? "font-medium text-emerald-600 dark:text-emerald-400" : "font-medium text-destructive"}>{v === "hit" ? "적중" : "빗나감"}</span>;
}

/** 예측 → 기록 → 적중 검증. 지평(1·5·21일) 마다 이론 순위표와 최근 예측 기록 */
export function ForecastSection({ fc, ticker }: { fc: Forecast; ticker: string }) {
  const [h, setH] = useState<string>("5");
  const t = fc.tickers[ticker];
  if (!t) return null;
  const rows = t.rows[h] ?? [];
  const s = summarizeFc(rows);
  const bestName = t.best[h] ?? null;
  const logs = [...(t.logs[h] ?? [])].slice(-15).reverse();
  const baseRate = t.base_rate[h];
  const resolved = logs.filter((l) => l.y != null);
  const num = (v: string | number | null | undefined): number | null => (typeof v === "number" ? v : null);
  const baseHits = resolved.filter((l) => hitOf(num(l[BASE_NAME]), l.y) === "hit").length;
  const bestHits = resolved.filter((l) => hitOf(bestName ? num(l[bestName]) : null, l.y) === "hit").length;

  return (
    <Card className="min-w-0" data-testid={`forecast-${ticker}`}>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">
          {ticker} — 적중 검증: 확률을 기록하고 실제 결과와 대조
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {fc.start}부터 매월 첫 거래일마다 <span className="text-foreground">그때까지 확정된 데이터만으로</span> 각 이론의 P(N일 뒤 상승)을 다시 추정 → 매일 기록 → 실제 결과와 대조(기준일{" "}
          {fc.end}). 스킬 = “과거 평균만 말하기” 대비 Brier 개선(0%면 같음). 구간이 0 을 담으면 차이가 우연이라는 뜻.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`rounded-lg p-3 ${s.robust > 0 ? "bg-emerald-500/15" : "bg-amber-500/15"}`} role="note">
          <p className="text-sm font-medium">
            {h}일 지평 · 검증을 통과한 이론 {s.robust} / {s.total}개
            {s.robust === 0 && " — 이 지평에서는 어떤 이론도 과거 평균보다 정확하지 않다(차이가 우연의 범위)"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            통과 기준: 스킬 95% 구간이 0 을 넘고, 전반(2010~17)·후반(2018~)·다른 종목에서도 같은 방향. 방향 적중률이 기저율보다 높은 이론 {s.accWins}개.
            {s.best && (
              <>
                {" "}
                가장 나은 이론은 “{s.best.name}” {fmtProb(s.best.acc)}(기저율 {fmtProb(s.best.acc_base)}).
              </>
            )}
          </p>
        </div>

        <Tabs value={h} onValueChange={setH}>
          <TabsList aria-label="예측 지평">
            {HORIZONS.map((x) => (
              <TabsTrigger key={x.key} value={x.key}>
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="grid gap-3 sm:grid-cols-3">
          <Tile label="이 기간 기저율 P(상승)" value={fmtProb(baseRate)} sub={`과거 평균만으로 방향 적중 ${fmtProb(s.base?.acc)}`} />
          <Tile label="최근 기록 · 기저율 적중" value={resolved.length ? `${baseHits}/${resolved.length}` : "-"} sub="기록 15거래일 가운데 확정된 것" />
          <Tile label={`최근 기록 · ${bestName ?? "이론"} 적중`} value={resolved.length && bestName ? `${bestHits}/${resolved.length}` : "-"} sub="스킬이 0 에 가까우면 차이도 우연" />
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>이론</TableHead>
                <TableHead className="text-right">스킬 [95% 구간]</TableHead>
                <TableHead className="text-right">방향 적중</TableHead>
                <TableHead className="text-right">60% 이상 예측</TableHead>
                <TableHead className="text-right">그때 평균 vs 전체</TableHead>
                <TableHead className="text-right">전반 · 후반 · 최근3년</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, 14).map((r, i) => (
                <TableRow key={r.name} className={isBaseName(r.name) ? "bg-muted/50" : undefined}>
                  <TableCell className="max-w-[260px]">
                    <span className="text-xs text-muted-foreground tabular-nums">{i + 1}</span> {r.name}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${r.skill_lo != null && r.skill_lo > 0 ? "font-medium text-emerald-600 dark:text-emerald-400" : ""}`}>
                    {fmtSkill(r.skill)} <span className="text-xs text-muted-foreground">[{fmtSkill(r.skill_lo)}, {fmtSkill(r.skill_hi)}]</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className={`font-medium ${TONE_TEXT[shortTone(r.acc)]}`}>{fmtProb(r.acc)}</span>{" "}
                    <span className="text-xs text-muted-foreground">(기저 {fmtProb(r.acc_base)})</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.hi_n > 0 ? (
                      <>
                        {r.hi_n.toLocaleString()}회 · {fmtProb(r.hi_hit)}
                      </>
                    ) : (
                      <span className="text-muted-foreground">없음</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtPct(r.ret_call, 2)} <span className="text-xs text-muted-foreground">vs {fmtPct(r.ret_all, 2)}</span>
                  </TableCell>
                  <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {fmtSkill(r.skill_h1)} · {fmtSkill(r.skill_h2)} · {fmtSkill(r.skill_recent)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">예측 기록 — 최근 15거래일 · {h}일 뒤</h3>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>예측일(마감)</TableHead>
                  <TableHead className="text-right">기저율 P</TableHead>
                  {bestName && <TableHead className="text-right">{bestName.length > 18 ? `${bestName.slice(0, 18)}…` : bestName} P</TableHead>}
                  <TableHead className="text-right">{h}일 뒤 수익률</TableHead>
                  <TableHead className="text-right">기저율</TableHead>
                  {bestName && <TableHead className="text-right">이론</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l: FcLogRow) => {
                  const pb = num(l[BASE_NAME]);
                  const pt = bestName ? num(l[bestName]) : null;
                  return (
                    <TableRow key={l.date}>
                      <TableCell className="whitespace-nowrap tabular-nums">{l.date.slice(5)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtProb(pb)}</TableCell>
                      {bestName && <TableCell className="text-right tabular-nums">{fmtProb(pt)}</TableCell>}
                      <TableCell className={`text-right tabular-nums ${l.ret == null ? "text-muted-foreground" : ""}`}>
                        {l.y == null ? "진행 중" : fmtPct(l.ret)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Mark v={hitOf(pb, l.y)} />
                      </TableCell>
                      {bestName && (
                        <TableCell className="text-right">
                          <Mark v={hitOf(pt, l.y)} />
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            지금(마감 기준) 기저율 P(상승): {HORIZONS.map((x) => `${x.key}일 ${fmtProb(t.cur[x.key]?.[BASE_NAME])}`).join(" · ")}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

