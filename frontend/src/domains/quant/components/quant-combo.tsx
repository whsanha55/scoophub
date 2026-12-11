"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ComboReport, ComboRow } from "../types";
import { TONE_TEXT, comboGrade, comboGradeTone, fmtPct } from "../lib/format";

const num = (v: number | { n: number; win: number } | undefined): number => (typeof v === "number" ? v : Number.NaN);
const win = (x: { n: number; win: number } | null | undefined) => (x ? `${(x.win * 100).toFixed(1)}%(${x.n})` : "-");
const sgn = (v: number | null) => (v == null ? "-" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(0)}p`);

/** 4시간 보유 승률 콤보 — 1시간·4시간·일봉 조건 조합의 탐색·검증·전방 추적 */
export function ComboSection({ cm }: { cm: ComboReport }) {
  const passed = cm.passed ?? [];
  const robust = cm.robust ?? [];
  const names = new Set(passed.map((r) => r.name));
  const rows: ComboRow[] = [...passed, ...(cm.small ?? []).filter((r) => !names.has(r.name) && (names.add(r.name), true)), ...robust.filter((r) => !names.has(r.name) && (names.add(r.name), true))];
  const track = cm.track ?? [];
  const trackOf = (name: string) => track.find((t) => t.name === name);
  const baseE = num(cm.base.e);
  const baseV = num(cm.base.v);
  const lastBar = Object.values(cm.last_bar ?? {})[0]?.slice(0, 16) ?? "-";
  return (
    <Card className="min-w-0" data-testid="combo-section">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">⚡ 4시간 보유 승률 콤보 — 1시간봉·4시간봉·일봉</CardTitle>
        <p className="text-sm text-muted-foreground">
          1시간봉 종가에 사서 4거래시간 뒤 팔 때 오를 확률. 조건 {cm.tested}개 조합을 앞절반(탐색)에서 고르고 뒷절반(검증, {cm.split}~)에서 다시 채점. 기저율 탐색{" "}
          {(baseE * 100).toFixed(1)}% / 검증 {(baseV * 100).toFixed(1)}% · 마지막 봉 {lastBar}(뉴욕)
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-border p-3">
            <div className="text-2xl font-bold tabular-nums">{passed.length}</div>
            <div className="text-xs text-muted-foreground">양쪽 구간 75% 이상이면서 표본 조건(탐색 40건)까지 충족 — 없으면 0. 표본 작은 75%는 {(cm.small ?? []).length}개(아래 표 &quot;표본 작음&quot;)</div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-2xl font-bold tabular-nums">{robust.length}</div>
            <div className="text-xs text-muted-foreground">안정형 — 양쪽 구간 65% 이상·두 종목 60% 이상·합계 120건 이상</div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-2xl font-bold tabular-nums">{(Math.max(0, ...robust.map((r) => Math.min(r.e?.win ?? 0, r.v?.win ?? 0))) * 100).toFixed(0)}%</div>
            <div className="text-xs text-muted-foreground">신뢰 가능한 승률의 천장(양쪽 구간 중 낮은 쪽의 최댓값) — 75%는 표본 20여 번에서만 나온다</div>
          </div>
        </div>

        <div className="min-w-0 overflow-x-auto">
          <Table className="table-fixed [&_td]:whitespace-normal [&_th]:whitespace-normal">
            <colgroup>
              {[29, 8, 10, 10, 11, 12, 11, 9].map((w) => (
                <col key={w} style={{ width: `${w}%` }} />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead>콤보</TableHead>
                <TableHead>등급</TableHead>
                <TableHead className="text-right">탐색 승률(n)</TableHead>
                <TableHead className="text-right">검증 승률(n)</TableHead>
                <TableHead className="text-right">시간대 기저 대비</TableHead>
                <TableHead className="text-right">비중복 매매</TableHead>
                <TableHead className="text-right">누적 추적 적중</TableHead>
                <TableHead>지금</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const g = comboGrade(r.e, r.v);
                const t = trackOf(r.name);
                return (
                  <TableRow key={r.name}>
                    <TableCell>
                      <span className="font-medium leading-snug">{r.name}</span>
                    </TableCell>
                    <TableCell>
                      <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${TONE_TEXT[comboGradeTone(g)]}`}>{g}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{win(r.e)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{win(r.v)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {sgn(r.lift_e)} / {sgn(r.lift_v)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.tr ? `${(r.tr.win * 100).toFixed(1)}%(${r.tr.n}건) · ${fmtPct(r.tr.avg)}` : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{t && t.hit != null ? `${(t.hit * 100).toFixed(1)}%(${t.resolved}번) · 전방 ${t.f_res}/${t.f_fired} 확정` : "-"}</TableCell>
                    <TableCell className="text-xs">
                      {Object.entries(r.now ?? {}).map(([tk, v]) => (
                        <span key={tk} className={`mr-2 ${v.active ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}`}>
                          {tk} {v.active ? "발동" : "대기"}
                        </span>
                      ))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <p className="text-xs text-muted-foreground">
          장 후반(13:30~15:30) 매수 조합은 4시간에 마감 넘김이 들어 있다 — 그 시간에 그냥 사도{" "}
          {(cm.timing?.find((t) => t.keys.includes("s_late"))?.e?.win ?? Number.NaN) ? ((cm.timing.find((t) => t.keys.includes("s_late"))?.e?.win ?? 0) * 100).toFixed(1) + "%" : "-"}라
          &apos;시간대 기저 대비&apos;가 순수 엣지다. 신뢰 가능한 승률의 천장은 약 65~72%(지표 전부를 넣은 로지스틱도 75% 구간을 만들지 못함). 분석 전용.
        </p>
      </CardContent>
    </Card>
  );
}
