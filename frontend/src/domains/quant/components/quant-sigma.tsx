"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SigmaReport, SigmaRow } from "../types";
import { SIGMA_ADD_SRC, TONE_TEXT, fmtPrice, rangeDirection, sigmaAddNote, sigmaAhNote, sigmaSrcShort, sigmaUsedList, touchPartsOk } from "../lib/format";

const pc = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? "-" : `${(v * 100).toFixed(d)}%`);
const pp = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
const VOL = ["가장 낮음", "낮음", "보통", "높음", "가장 높음"];

/** 시그마 레인지 방향 예측 — N일 ±1σ 밴드, 상·하단 도달 확률, 실제 도달 이력과 전방 추적 */
export function SigmaSection({ sr }: { sr: SigmaReport }) {
  const tickers = Object.keys(sr.tickers);
  const [t, setT] = useState<string>(tickers[0] ?? "QQQ");
  const R = sr.tickers[t];
  if (!R) return null;
  const tr = R.track;
  const byN = Object.entries(tr.by_N ?? {});
  const addNote = sigmaAddNote(R.rows.find((r) => r.src === SIGMA_ADD_SRC)?.add);
  const ahRow = R.rows.find((r) => r.ah);
  const ahNote = ahRow ? sigmaAhNote(ahRow.ah, ahRow.p_up, ahRow.p_dn) : null;
  const toneOf = (r: SigmaRow) => (rangeDirection(r.fu, r.fd) === "하단 먼저" ? TONE_TEXT.bad : rangeDirection(r.fu, r.fd) === "상단 먼저" ? TONE_TEXT.high : "text-muted-foreground");
  return (
    <Card className="min-w-0" data-testid="sigma-section">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">📐 시그마 레인지 방향 예측 — N일 뒤 ±1σ 밴드와 상·하단 도달 확률</CardTitle>
        <p className="text-sm text-muted-foreground">
          σ = 최근 20일 변동성(연율화) {pc(R.sig)}(3년 내 {(R.vol_pct * 100).toFixed(0)}%분위 · {VOL[R.vol_bucket] ?? "-"}), 200일선 {R.up200 ? "위" : "아래"} · {R.as_of} 종가 {fmtPrice(R.close)}. 이론값(추세 없는
          랜덤워크): 도달 {pc(sr.theory_touch)}씩, N일 뒤 밴드 밖 {pc(sr.theory_end)}씩. 도달 = 이후 N일 중 고가가 상단 이상 / 저가가 하단 이하.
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

        <div className="overflow-x-auto">
          <Table className="table-fixed [&_td]:whitespace-normal [&_th]:whitespace-normal">
            <colgroup>
              {[6, 13, 13, 9, 9, 15, 13, 13, 9].map((w) => (
                <col key={w} style={{ width: `${w}%` }} />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead>N</TableHead>
                <TableHead>상단(+1σ)</TableHead>
                <TableHead>하단(−1σ)</TableHead>
                <TableHead className="text-right">상단 도달</TableHead>
                <TableHead className="text-right">하단 도달</TableHead>
                <TableHead className="text-right">먼저 닿은 쪽 상/하/없음</TableHead>
                <TableHead className="text-right">N일 뒤 위/안/아래</TableHead>
                <TableHead className="text-right">전체 이력 도달 상/하</TableHead>
                <TableHead>방향</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {R.rows.map((r) => (
                <TableRow key={r.N}>
                  <TableCell className="font-medium">{r.N}일</TableCell>
                  <TableCell className="tabular-nums">
                    <span className="font-medium">{fmtPrice(r.upper)}</span> <span className="text-xs text-muted-foreground">{pp(r.up_pct)}</span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <span className="font-medium">{fmtPrice(r.lower)}</span> <span className="text-xs text-muted-foreground">{pp(r.dn_pct)}</span>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{pc(r.p_up)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{pc(r.p_dn)}</TableCell>
                  <TableCell className="text-right tabular-nums" title={touchPartsOk(r.fu, r.fd, r.fn) ? undefined : "합이 1이 아님"}>
                    {pc(r.fu)} / {pc(r.fd)} / {pc(r.fn)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {pc(r.eu)} / {pc(r.ei)} / {pc(r.ed)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {pc(r.all_tu)} / {pc(r.all_td)} <span className="text-xs text-muted-foreground">({r.all_n})</span>
                  </TableCell>
                  <TableCell className={`text-xs font-semibold ${toneOf(r)}`}>{rangeDirection(r.fu, r.fd)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-border p-3">
            <div className="font-medium">전방 추적 — 발행한 밴드가 실제로 닿았는가</div>
            <p className="mt-1 text-muted-foreground tabular-nums">
              발행 {tr.issued}건 · 확정 {tr.resolved}건
              {tr.resolved > 0 && tr.pred_up != null ? (
                <>
                  {" "}
                  · 상단 예측 {pc(tr.pred_up)} → 실제 <span className="font-medium text-foreground">{pc(tr.real_up)}</span> · 하단 예측 {pc(tr.pred_dn)} → 실제{" "}
                  <span className="font-medium text-foreground">{pc(tr.real_dn)}</span>
                </>
              ) : (
                " — N일이 지나면 채워진다"
              )}
            </p>
            {byN.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {byN.map(([N, b]) => `${N}일(n=${b.n}): 상 ${pc(b.pred_up)}→${pc(b.real_up)} · 하 ${pc(b.pred_dn)}→${pc(b.real_dn)}`).join(" ｜ ")}
              </p>
            )}
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="font-medium">예측 근거</div>
            <p className="mt-1 text-muted-foreground">
              예측치는 지금과 같은 상태(변동성 구간 × 200일선 위/아래)였던 날들의 실제 빈도다. 후보(무조건 / 변동성 구간 / 변동성×추세)를 매달 이전 데이터로 추정해 다음 달을 채점했을 때 Brier 개선이 0보다
              큰 가장 구체적인 후보를 행마다 쓴다. 1일에는 가산 모형(칸 빈도 + 내재/실현 변동성 비율)이 같은 날짜의 칸 빈도보다 나을 때만 그것으로 바꾼다.
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">사용 근거 — {sigmaUsedList(R.rows)}</p>
            {addNote && <p className="mt-1 text-xs tabular-nums">{addNote}</p>}
            {ahNote && (
              <p className="mt-1 text-xs tabular-nums" data-testid="sigma-ah-note">
                {ahNote}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {R.rows.map((r) => `${r.N}일 ${Object.entries(r.wf ?? {}).map(([k, v]) => `${sigmaSrcShort(k)} ${(v.up * 100).toFixed(1)}/${(v.dn * 100).toFixed(1)}`).join(" · ")}`).join(" ｜ ")} (%p)
            </p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          변동성이 높았던 뒤에는 변동성이 꺼지며 밴드가 넓게 잡혀 이론값보다 덜 닿는다 — 그래서 변동성 구간 조건부가 걸어가며 점수를 얻는다. &apos;방향&apos;은 먼저 닿는 쪽 확률 차이가 5%p 이상일 때만
          붙이며, 절반가량은 어느 밴드에도 닿지 않는다. 발행 확률이 35% 이상인 날은 상단을 과소·하단을 과잉 발행하는 쏠림(2019~ 사후 통계: 상단 +3.8~+8.5%p · 하단 −5%p)이 있으니 &apos;더 위로 / 덜 아래로&apos; 읽는다. 분석 전용.
        </p>
      </CardContent>
    </Card>
  );
}
