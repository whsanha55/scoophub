"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { OptionsReport, SizingBacktest } from "../types";
import { fmtPct, fmtPrice, fmtProb, fmtSkill, ivMinusReal, termLabel } from "../lib/format";

const ORDER = ["QQQ", "SOXX"];

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="break-keep text-lg font-semibold tabular-nums">{value}</div>
      {sub && <div className="break-keep text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function pctPt(v: number | null | undefined, d = 1): string {
  if (v == null || Number.isNaN(v)) return "-";
  return `${v > 0 ? "+" : ""}${(v * 100).toFixed(d)}%p`;
}

/** 옵션 데이터 — 장기 역사가 있는 옵션 지수의 예측력 검증 + 현재 체인 스냅샷 */
export function OptionsSection({ opt }: { opt: OptionsReport }) {
  const rows = opt.rows ?? [];
  const npass = rows.filter((r) => r.pass).length;
  const bwd = rows.filter((r) => r.name.includes("백워데이션") && r.h === 5);
  return (
    <Card className="min-w-0" data-testid="options-section">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">옵션 시계판 — 지수 예측력 검증 · 현재 체인</CardTitle>
        <p className="text-sm text-muted-foreground">
          장기 역사가 있는 옵션 지수(VIX·VIX3M·VIX9D·VVIX·SKEW·VRP)는 기술지표 연구와 같은 방식으로 검증(탐색 2011~17 → 검증 2018~). 체인(내재변동성·스큐·풋/콜)은 무료로
          역사가 없어 매일 기록만 쌓는다({opt.snapshot_rows}행).
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`rounded-lg p-3 ${npass > 0 ? "bg-emerald-500/15" : "bg-amber-500/15"}`} role="note">
          <p className="text-sm font-medium">
            옵션 지표 후보 {rows.length}개 중 검증을 통과한 것 {npass}개
            {npass === 0 && " — 옵션에서 나오는 지표도 단기 방향 예측에서는 과거 평균을 이기지 못한다"}
          </p>
          {bwd.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              눈에 띄는 패턴 하나: VIX가 VIX3M을 웃도는 날(역전) 뒤 5일 —{" "}
              {bwd.map((r) => `${r.ticker} 상승 콸 ${r.up_n}회 적중 ${fmtProb(r.up_hit)}`).join(" · ")} (기저율 대비 {bwd.map((r) => fmtSkill(r.up_lift)).join(" · ")}). 통계적으로는
              우연과 구분되지 않는다.
            </p>
          )}
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          {ORDER.filter((t) => opt.states[t]).map((t) => {
            const s = opt.states[t];
            const ch = s.chain;
            return (
              <Card key={t} className="min-w-0">
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-lg font-bold">{t}</span>
                    <span className="text-xs text-muted-foreground">
                      지수 {s.as_of} 기준일 · VIX {s.VIX.toFixed(1)}(3년 분위 {fmtProb(s.pct3?.VIX ?? null)}) · VIX3M {s.VIX3M.toFixed(1)} · VIX9D {s.VIX9D.toFixed(1)} · VVIX {s.VVIX.toFixed(0)}
                      (분위 {fmtProb(s.pct3?.VVIX ?? null)}) · SKEW {s.SKEW.toFixed(0)}(분위 {fmtProb(s.pct3?.SKEW ?? null)})
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Tile label="VIX / VIX3M (기간 구조)" value={`${s.term.toFixed(2)} · ${termLabel(s.term)}`} sub={`1 초과면 단기 공포가 앞에 몰림 · 초단기 VIX9D/VIX ${s.term9.toFixed(2)}`} />
                    <Tile label="VRP = VIX − 실현 20일" value={pctPt(s.vrp / 100)} sub="음수면 옵션이 최근 움직임보다 싸다" />
                    {ch && (
                      <>
                        <Tile label="30일 내재변동성 (ATM)" value={`${(ch.iv30 * 100).toFixed(1)}%`} sub={`만기 ${ch.iv_dte[0]}·${ch.iv_dte[1]}일 보간 · 실현 20일 ${(ch.real20 * 100).toFixed(1)}% (${pctPt(ivMinusReal(ch.iv30, ch.real20))})`} />
                        <Tile
                          label="풋/콜 비율 (90일 이내)"
                          value={`${ch.pcr_vol?.toFixed(2) ?? "-"} / ${ch.pcr_oi?.toFixed(2) ?? "-"}`}
                          sub={`거래량 / 미결제 · 스큐(−5% 풋 − +5% 콜, ${ch.skew_dte}일) ${pctPt(ch.skew)}`}
                        />
                        <Tile label="−5% 외가격 풋 매도 프리미엄" value={ch.put5_ann == null ? "-" : `연 ${(ch.put5_ann * 100).toFixed(0)}%`} sub={`행사가 ${fmtPrice(ch.put5_strike)} · ${ch.put5_dte}일 만기 · 그날 프리미엄의 연율화일 뿐(실현 수익 아님)`} />
                        <Tile label="기초자산 가격(체인 시점)" value={fmtPrice(ch.spot)} sub={ch.date} />
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <details className="rounded-lg border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">예측력 검증표 (지평 5일 · 검증 구간 순)</summary>
          <div className="mt-3 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>종목</TableHead>
                  <TableHead>옵션 지표</TableHead>
                  <TableHead className="text-right">탐색 스킬</TableHead>
                  <TableHead className="text-right">검증 스킬 [95%]</TableHead>
                  <TableHead className="text-right">상승 콜: 회수 · 적중</TableHead>
                  <TableHead className="text-right">그때 평균 vs 전체</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows
                  .filter((r) => r.h === 5)
                  .sort((a, b) => (b.skill ?? -9) - (a.skill ?? -9))
                  .slice(0, 12)
                  .map((r) => (
                    <TableRow key={`${r.ticker}-${r.name}`}>
                      <TableCell className="font-medium">{r.ticker}</TableCell>
                      <TableCell>{r.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtSkill(r.sel_skill)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtSkill(r.skill)} <span className="text-xs text-muted-foreground">[{fmtSkill(r.lo95)}, {fmtSkill(r.hi95)}]</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.up_n} · {fmtProb(r.up_hit)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtPct(r.ret_call, 2)} <span className="text-xs text-muted-foreground">vs {fmtPct(r.ret_all, 2)}</span>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

const STRATS = ["보유", "200일선 필터", "변동성 조절(20%)", "변동성 조절(주간)", "200일선 필터 + 변동성 조절"];

/** 리스크 관리 백테스트 — 변동성 조절·200일선 필터·분할 매수 */
export function SizingSection({ sizing }: { sizing: SizingBacktest }) {
  return (
    <Card className="min-w-0" data-testid="sizing-section">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">리스크 관리 백테스트 — 얼마나 들고, 나눠서 사느냐</CardTitle>
        <p className="text-sm text-muted-foreground">
          방향을 맞히는 게 아니라 비중을 어떻게 정하느냐. 비중은 그날 종가에 정해 다음 날 적용, 현금 수익 0, 리밸런스 비용 비중 1당 0.05%.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {ORDER.filter((t) => sizing.tickers[t]).map((t) => {
          const x = sizing.tickers[t];
          const b = x.sizing["보유"];
          const T = x.tranches;
          return (
            <div key={t}>
              <h3 className="mb-2 font-semibold">
                {t} · {b?.start ?? "-"}~ 보유 대비
              </h3>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>전략</TableHead>
                      <TableHead className="text-right">CAGR</TableHead>
                      <TableHead className="text-right">변동성</TableHead>
                      <TableHead className="text-right">Sharpe (보유 대비 [95%])</TableHead>
                      <TableHead className="text-right">최대 낙폭</TableHead>
                      <TableHead className="text-right">최악 1년</TableHead>
                      <TableHead className="text-right">평균 비중</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {STRATS.filter((k) => x.sizing[k]).map((k) => {
                      const m = x.sizing[k];
                      return (
                        <TableRow key={k} className={k.startsWith("변동성 조절(20%)") ? "bg-primary/10" : undefined}>
                          <TableCell className="whitespace-nowrap font-medium">{k}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtPct(m.cagr)}</TableCell>
                          <TableCell className="text-right tabular-nums">{(m.vol * 100).toFixed(1)}%</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {m.sharpe.toFixed(2)}{" "}
                            <span className="text-xs text-muted-foreground">
                              ({m.sharpe_diff >= 0 ? "+" : ""}
                              {m.sharpe_diff.toFixed(2)} [{(m.sharpe_diff_lo95 ?? 0) >= 0 ? "+" : ""}
                              {(m.sharpe_diff_lo95 ?? 0).toFixed(2)}, {(m.sharpe_diff_hi95 ?? 0) >= 0 ? "+" : ""}
                              {(m.sharpe_diff_hi95 ?? 0).toFixed(2)}])
                            </span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{fmtPct(m.mdd)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtPct(m.worst12)}</TableCell>
                          <TableCell className="text-right tabular-nums">{Math.round(m.avg_w * 100)}%</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3">
                  <div className="font-medium">정기 분할(3회) vs 한 번에 — 모든 시작일, 1년 뒤</div>
                  <p className="mt-1 text-muted-foreground">
                    분할 평균 {fmtPct(x.dca["3회"]?.mean)} · 중앙값 {fmtPct(x.dca["3회"]?.median)} · 하위 10% {fmtPct(x.dca["3회"]?.p10)} / 한 번에 평균{" "}
                    {fmtPct(x.dca["3회"]?.lump_mean)} · 하위 10% {fmtPct(x.dca["3회"]?.lump_p10)} · 분할이 이길 확률 {fmtProb(x.dca["3회"]?.p_beat_lump)}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <div className="font-medium">낙폭 −10% 도달일에 한 번에 vs 3등분(−10%·−15%·−20%) — {T?.n ?? 0}번</div>
                  <p className="mt-1 text-muted-foreground">
                    1년 뒤 평균 한 번에 {fmtPct(T?.lump.mean)} vs 3등분 {fmtPct(T?.tranche.mean)} · 하위 10% {fmtPct(T?.lump.p10)} vs {fmtPct(T?.tranche.p10)} · 3등분이 이길 확률{" "}
                    {fmtProb(T?.p_beat)} · 이후 −15% 추가 하락 {fmtProb(T?.p2_rate)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
