"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CommunityReport, StratEntry, RuleMetrics } from "../types";
import { fmtPct, ruleStatus } from "../lib/format";

const STRATS: { key: string; label: string }[] = [
  { key: "rsi2", label: "커너스 RSI(2)" },
  { key: "rsi2_open", label: "RSI(2) · 다음 시가" },
  { key: "dip", label: "급락 매수(3중 하나·스톱)" },
  { key: "ibs", label: "IBS 평균회귀" },
  { key: "monthend", label: "월말 조건부(TLT 대비)" },
  { key: "tom", label: "고전 월말 효과" },
  { key: "tuesday", label: "턴어라운드 터데이" },
];

const isStrat = (x: unknown): x is StratEntry => typeof x === "object" && x !== null && "all" in x && "desc" in (x as StratEntry);

const win = (m: RuleMetrics) => (m ? `${(m.win * 100).toFixed(1)}%` : "-");
const cell = (m: RuleMetrics) => (m ? `${win(m)} / ${fmtPct(m.avg)}` : "-");

/** 커뮤니티 인기 전략 검증 — 출처 설명 그대로 구현한 규칙의 매매 단위 성적과 오늘 신호 */
export function CommunitySection({ cm }: { cm: CommunityReport }) {
  const [t, setT] = useState<string>("QQQ");
  const R = cm.tickers[t] ?? {};
  const sess = R.session as Record<string, { cagr: number; vol: number; win: number; mdd: number }> | undefined;
  const timer = R.entry_timer as Record<string, Record<string, number | null> | null> | undefined;
  const dd10 = timer?.dd10;
  const tickers = Object.keys(cm.tickers);
  const rules = ruleStatus(cm.today[t]);
  return (
    <Card className="min-w-0" data-testid="community-section">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">커뮤니티 인기 전략 검증 — 설명 그대로 구현해서 매매 단위로 채점</CardTitle>
        <p className="text-sm text-muted-foreground">
          웹에서 돌고 있는 규칙을 숫자를 보기 전에 고정해 그대로 백테스트. 신호는 종가 확정, 비용 편도 0.05%, 현금 0%, 한 번에 한 포지션. 핵심 질문은 &quot;공개된 뒤(2018~)에도
          남아 있는가&quot;.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={t} onValueChange={setT}>
          <TabsList aria-label="종목 선택">
            {tickers.map((x) => (
              <TabsTrigger key={x} value={x}>
                {x}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap gap-2" data-testid="rules-today">
          {rules.map((r) => (
            <span
              key={r.key}
              title={r.note}
              className={`rounded-md border px-2 py-1 text-xs ${r.active ? "border-emerald-500/50 bg-emerald-500/15" : "border-border"}`}
            >
              <span className="font-medium">{r.name}</span>{" "}
              <span className={r.active ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>{r.active ? "발동" : "대기"}</span>
              <span className="ml-1 text-muted-foreground tabular-nums">· {r.note}</span>
            </span>
          ))}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>전략</TableHead>
                <TableHead className="text-right">거래</TableHead>
                <TableHead className="text-right">승률</TableHead>
                <TableHead className="text-right">거래당 평균</TableHead>
                <TableHead className="text-right">손익비(PF)</TableHead>
                <TableHead className="text-right">보유</TableHead>
                <TableHead className="text-right">최악 거래</TableHead>
                <TableHead className="text-right">2018~ 승률 / 평균</TableHead>
                <TableHead className="text-right">최근 3년</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {STRATS.map(({ key, label }) => {
                const e = R[key];
                if (!isStrat(e) || !e.all) {
                  return (
                    <TableRow key={key}>
                      <TableCell className="font-medium">{label}</TableCell>
                      <TableCell colSpan={8} className="text-right text-muted-foreground">
                        표본 부족
                      </TableCell>
                    </TableRow>
                  );
                }
                const a = e.all;
                return (
                  <TableRow key={key} className={key === "ibs" || key === "rsi2" ? "bg-primary/5" : undefined} title={e.desc}>
                    <TableCell className="max-w-[220px]">
                      <span className="font-medium">{label}</span>
                      <span title={e.desc} className="block max-w-[260px] truncate text-[11px] text-muted-foreground">{e.desc}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{a.n}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{win(a)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtPct(a.avg)}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.pf == null ? "-" : a.pf.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.hold.toFixed(1)}일</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtPct(a.worst)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cell(e["2018~"] ?? null)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cell(e["최근 3년"] ?? null)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-border p-3">
            <div className="font-medium">야간만 들고 있기 vs 장중만</div>
            <p className="mt-1 text-muted-foreground tabular-nums">
              {sess ? (
                <>
                  야간(종가→다음 시가) CAGR {fmtPct(sess.overnight.cagr)} · 승률 {(sess.overnight.win * 100).toFixed(1)}% · 최대낙폭 {fmtPct(sess.overnight.mdd)} ｜ 장중(시가→종가) CAGR{" "}
                  {fmtPct(sess.intraday.cagr)} · 최대낙폭 {fmtPct(sess.intraday.mdd)} — 급락 매수 이득의 상당 부분이 야간에 생긴다. 매도는 장 중에 해도, 사는 것은 종가로.
                </>
              ) : (
                "-"
              )}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="font-medium">개발: 분할 매수 진입 타이밍 (낙폭 −10% 이하 {dd10?.n ?? 0}일 이력)</div>
            <p className="mt-1 text-muted-foreground tabular-nums">
              {dd10 && dd10.nw
                ? `신호가 없던 날은 RSI(2)<10 또는 IBS<0.2까지 평균 ${dd10.wait_w_mean?.toFixed(1)}일 기다리면 ${((dd10.better_price_rate ?? 0) * 100).toFixed(0)}% 더 싸게 사고(중앙값 ${fmtPct(
                    dd10.price_adv_median,
                  )}), 3개월 뒤 ${fmtPct(dd10.fwd63_imm_w)} → ${fmtPct(dd10.fwd63_sig_w)}. 이미 신호가 켜진 날은 ${((dd10.already_rate ?? 0) * 100).toFixed(0)}%라 그날 그냥 산다.`
                : "표본 부족"}
            </p>
          </div>
        </div>

        <details className="rounded-lg border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">출처</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {Object.entries(cm.sources).map(([k, v]) => (
              <li key={k}>
                <span className="font-medium text-foreground">{k}</span> — {v}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            커뮤니티 주장(SPY 승률 74~77%·월말 조건부 202회 66%·IBS 75%)은 이 표의 SPY 숫자로 재현된다. 승률은 높아도 거래당 +0.2~0.9%, 시장에 있는 날이 10~20%라 보유 수익을 넘지 못하고,
            최악 거래는 −10~−18%다. 분석 전용.
          </p>
        </details>
      </CardContent>
    </Card>
  );
}
