"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { countBy, isHttps } from "../lib/board";
import {
  DECISION_LABELS, LEDGER_DEFAULT, LEDGER_PAGE, LEDGER_PRESETS, LEDGER_STATUSES, LEDGER_WHEN, dday, decisionsFor, isRedo,
  ledgerView, ledgerVisible, sutoUrl, toLedgerRow, type Decision, type LedgerFilter, type LedgerRow, type LedgerSortKey,
} from "../lib/ledger";
import type { SutoItem } from "../types";
import { PlainCard, type OwnerActions } from "./item-card";
import { Chips, Search, SelectBox, Stats } from "./parts";

interface BoardProps {
  items: SutoItem[];
  today: string;
  actions: OwnerActions;
}

const mmdd = (s: string) => (s ? s.slice(5, 10).replace("-", ".") : "–");
const atText = (s: string) => (s ? s.slice(5, 16).replace("-", ".") : "–");

// 응모 장부(오너 전용): 응모완료·넘김·당첨, 응모일 최신순이 기본(ledger.html:217). 60건씩 더 보기.
export function LedgerBoard({ items, today, actions }: BoardProps) {
  const rows = useMemo(() => ledgerVisible(items.map(toLedgerRow), today), [items, today]);
  const [f, setF] = useState<LedgerFilter>(LEDGER_DEFAULT);
  const [preset, setPreset] = useState("");
  const [shown, setShown] = useState(LEDGER_PAGE);
  // 필터를 손으로 바꾸면 눌러 둔 요약 타일은 풀린다(ledger.html:476)
  const set = (patch: Partial<LedgerFilter>, keepPreset = false) => {
    setF((prev) => ({ ...prev, ...patch }));
    if (!keepPreset) setPreset("");
    setShown(LEDGER_PAGE);
  };
  const view = ledgerView(rows, f, today);
  // 상태가 없는 항목(웹에서 직접 넣은 항목 등)은 상태 칩에 걸리지 않아 표 아래 단순 카드로 보인다
  const others = rows.filter((r) => !LEDGER_STATUSES.includes(r.status));
  const statusCount = countBy(rows, LEDGER_STATUSES, (r, s) => r.status === s);
  const platforms = [...new Set(rows.map((r) => r.platform).filter(Boolean))].sort();

  // ledger.html:464-475 요약 숫자를 누르면 그 조건으로, 다시 누르면 기본으로
  const pick = (key: string) => {
    const next = preset === key ? "" : key;
    const p = LEDGER_PRESETS.find((x) => x.key === next);
    const valueFirst = next === "cand" || next === "redo"; // 후보는 봇이 처리하는 순서(가치 큰 순)에 가깝게
    set({
      statuses: p?.statuses ?? LEDGER_DEFAULT.statuses, when: p?.when ?? "", platform: "", q: "",
      ...(valueFirst ? { sortKey: "value", sortDir: -1 } : {}),
    }, true);
    setPreset(next);
  };
  const sortBy = (k: LedgerSortKey) =>
    set({ sortKey: k, sortDir: f.sortKey === k ? (f.sortDir === 1 ? -1 : 1) : k === "title" || k === "status" ? 1 : -1 }, true);
  const sortHead = (k: LedgerSortKey, label: string) => (
    <button type="button" onClick={() => sortBy(k)} className="cursor-pointer font-semibold hover:underline" aria-label={`${label} 기준 정렬`}>
      {label}{f.sortKey === k ? (f.sortDir === 1 ? " ↑" : " ↓") : ""}
    </button>
  );

  return (
    <div className="space-y-4">
      <Stats tiles={LEDGER_PRESETS.map((p) => ({ label: p.label, value: p.count(rows, today), pressed: preset === p.key, onClick: () => pick(p.key) }))} />
      <div className="space-y-2">
        <Chips
          label="상태"
          options={LEDGER_STATUSES.map((s) => ({ value: s, count: statusCount[s] }))}
          isOn={(s) => f.statuses.includes(s)}
          onToggle={(s) => set({ statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s] })}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SelectBox label="플랫폼" value={f.platform} options={[["", "플랫폼 전체"], ...platforms.map((p): [string, string] => [p, p])]} onChange={(platform) => set({ platform })} />
          <SelectBox label="기간" value={f.when} options={LEDGER_WHEN} onChange={(when) => set({ when })} />
          <Search value={f.q} onChange={(q) => set({ q })} placeholder="제목·주최·경품·남긴 글 검색" />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{view.length}건 표시 · 전체 {rows.length}건</p>
      {/* 표의 최소 폭이 바깥(사이드바 옆 본문)을 밀어 페이지가 넘치지 않게, 폭 계산에서 빼고 이 안에서만 가로 스크롤한다 */}
      <div className="md:overflow-x-auto md:rounded-lg md:border md:[contain:inline-size]">
        <table className="w-full text-sm max-md:block">
          <thead className="bg-muted text-left max-md:hidden">
            <tr className="[&>th]:px-2 [&>th]:py-2 [&>th]:whitespace-nowrap">
              <th>{sortHead("title", "이벤트")}</th>
              <th>플랫폼</th>
              <th>{sortHead("value", "경품 · 당첨자 · 추정 가치")}</th>
              <th>한 일 · 남긴 글</th>
              <th>{sortHead("status", "상태")}</th>
              <th>{sortHead("at", "응모일")}</th>
              <th>{sortHead("end", "마감")}</th>
              <th>{sortHead("result", "발표")}</th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {view.length === 0 && (
              <tr className="max-md:block">
                <td colSpan={8} className="p-8 text-center text-muted-foreground max-md:block">
                  {rows.length ? "조건에 맞는 응모가 없어요. 상태나 기간을 넓혀 보세요." : "아직 기록이 없어요. 첫 동기화 뒤에 채워집니다."}
                </td>
              </tr>
            )}
            {view.slice(0, shown).map((r) => <LedgerRowView key={r.item.id} row={r} today={today} actions={actions} />)}
          </tbody>
        </table>
      </div>
      {view.length > shown && (
        <Button variant="outline" onClick={() => setShown((n) => n + LEDGER_PAGE)} className="w-full cursor-pointer">
          더 보기 ({(view.length - shown).toLocaleString("ko-KR")}건 남음)
        </Button>
      )}
      {others.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {others.map((r) => <PlainCard key={r.item.id} board="suto" item={r.item} owner actions={actions} />)}
        </div>
      )}
    </div>
  );
}

// ledger.html:345-359. 760px 아래에서는 표 행이 카드가 된다(ledger.html:129-139).
function LedgerRowView({ row: r, today, actions }: { row: LedgerRow; today: string; actions: OwnerActions }) {
  const endD = dday(r.end, today);
  const resultD = dday(r.result, today);
  return (
    <tr className="border-t align-top [&>td]:px-2 [&>td]:py-2 max-md:mb-2 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:rounded-lg max-md:border max-md:bg-card max-md:p-3 max-md:[&>td]:p-0">
      <td className="max-md:block md:min-w-44">
        <a href={sutoUrl(r)} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium hover:underline">{r.title || r.wrId}</a>
        <div className="text-xs text-muted-foreground">
          {r.host}
          {isHttps(r.link) && <> · <a href={r.link} target="_blank" rel="noopener noreferrer" className="cursor-pointer text-primary hover:underline">응모 페이지 ↗</a></>}
        </div>
      </td>
      <td className="whitespace-nowrap text-xs text-muted-foreground max-md:hidden">{r.platform || "–"}</td>
      <td className="max-md:col-span-2 max-md:block">
        {r.prize || "–"}
        {r.winners && <span className="text-muted-foreground"> · {r.winners}명</span>}
        {r.value !== null
          ? <span className="block text-xs tabular-nums">1인당 약 {r.value.toLocaleString("ko-KR")}원</span>
          : (r.status === "후보" || isRedo(r, today)) && <span className="block text-xs text-muted-foreground">가치 추정 전</span>}
      </td>
      <td className="max-md:col-span-2 max-md:block md:max-w-64">
        {r.winState && <div className="text-xs text-primary">{r.winState}{r.winWhy ? ` · ${r.winWhy}` : ""}</div>}
        {r.winLook && <div className="text-xs text-muted-foreground">확인한 곳: {r.winLook}</div>}
        {r.task && <div className="text-xs text-muted-foreground">{r.task}</div>}
        {r.what && <p className="line-clamp-2 text-xs" title={r.what}>{r.what}</p>}
        <LedgerDecision row={r} today={today} onMark={actions.onMark} />
      </td>
      <td className="max-md:col-start-2 max-md:row-start-1 max-md:block max-md:text-right">
        <span className="inline-block rounded-full border px-2 py-0.5 text-xs whitespace-nowrap">{r.status || "–"}</span>
        {r.by && <span className="block text-xs text-muted-foreground">{r.by}</span>}
      </td>
      <td className="whitespace-nowrap font-mono text-xs max-md:hidden">{atText(r.at)}</td>
      <td className="whitespace-nowrap font-mono text-xs max-md:hidden">
        {mmdd(r.end)}
        {endD && <div className={cn(endD === "오늘" || /^D-[1-3]$/.test(endD) ? "font-semibold text-destructive" : "text-muted-foreground")}>{endD}</div>}
      </td>
      <td className="whitespace-nowrap font-mono text-xs max-md:hidden">
        {mmdd(r.result)}
        <div className="text-muted-foreground">{resultD || r.rstate}</div>
      </td>
      <td className="font-mono text-xs text-muted-foreground max-md:col-span-2 max-md:block md:hidden">
        응모 {atText(r.at).slice(0, 5)} · 마감 {mmdd(r.end)}{endD && ` (${endD})`} · 발표 {mmdd(r.result)} {r.rstate}
      </td>
    </tr>
  );
}

// ledger.html:368-379 결정 버튼: 대상 행(넘김·보류·후보·다시 볼 버림)에만. 고르면 다음 회차가 처리할 요청(대기)이 된다.
function LedgerDecision({ row: r, today, onMark }: { row: LedgerRow; today: string; onMark: OwnerActions["onMark"] }) {
  const decisions = decisionsFor(r, today);
  const mark = r.item.mark;
  const [memo, setMemo] = useState(mark?.memo ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!decisions) return null;

  const decided = mark?.status ?? null;
  const pending = !!decided && mark?.req_state === "대기";
  const label = decisions.find(([k]) => k === decided)?.[1] ?? Object.entries(DECISION_LABELS).find(([k]) => k === decided)?.[1] ?? decided;
  const save = async (status: Decision | null) => {
    setBusy(true);
    setError(await onMark(r.item.id, { status, memo: memo.trim() }));
    setBusy(false);
  };

  return (
    <div className="mt-2 space-y-1.5 rounded-md bg-muted/50 p-2">
      {r.status !== "후보" && (
        <textarea
          value={memo}
          rows={1}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="봇에게 남길 말 (예: 정답 3번, 이 계정 태그)"
          aria-label="메모"
          className="w-full rounded-md border bg-background px-2 py-1 text-xs"
        />
      )}
      <div className="flex flex-wrap gap-1">
        {decisions.map(([k, text]) => (
          <Button
            key={k}
            size="xs"
            variant={pending && decided === k ? "default" : "outline"}
            aria-pressed={pending && decided === k}
            disabled={busy}
            onClick={() => save(k)}
            className="cursor-pointer"
          >
            {text}
          </Button>
        ))}
        {pending && <Button size="xs" variant="ghost" disabled={busy} onClick={() => save(null)} className="cursor-pointer">취소</Button>}
      </div>
      {decided && (
        <p className="text-xs text-muted-foreground">
          {pending ? `다음 회차에 처리돼요 · ${label}` : `처리됨${mark?.req_result ? ` · ${mark.req_result}` : ""}`}
        </p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
