"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { countBy, isHttps } from "../lib/board";
import {
  DECISION_LABELS, IG_STEP, VERDICTS, canJudge, LEDGER_CHIP_STATUSES, LEDGER_DEFAULT, LEDGER_PAGE, LEDGER_STATUSES, LEDGER_SWITCHES, LEDGER_VIEWS, LEDGER_WHEN, dday,
  decisionsFor, doneSummary, igNextText, igPending, igPendingText, igShifted, isRedo, ledgerNowOf, ledgerReqOf, ledgerView, ledgerVisible,
  switchState, sutoUrl, todoGroups, toLedgerRow, type Decision, type LedgerFilter, type LedgerRow, type LedgerSortKey,
} from "../lib/ledger";
import type { SutoItem, SutoVerdictInput } from "../types";
import { ItemHistory } from "./item-history";
import { PlainCard, type OnSetting, type OwnerActions } from "./item-card";
import { Chips, SelectBox } from "./parts";

interface BoardProps {
  items: SutoItem[];
  settings: Record<string, unknown>;
  today: string;
  actions: OwnerActions;
  onSetting: OnSetting;
  onVerdict: OnVerdict;
}

type OnVerdict = (id: number, input: SutoVerdictInput) => Promise<string | null>;

const mmdd = (s: string) => (s ? s.slice(5, 10).replace("-", ".") : "–");
const atText = (s: string) => (s ? s.slice(5, 16).replace("-", ".") : "–");

// 응모 장부(오너 전용): 응모완료·넘김·당첨, 응모일 최신순이 기본(ledger.html:217). 60건씩 더 보기.
// 위에서부터 검색·보기 → 오너 할 일 → 적용 중인 조건 → 표. 매일 하는 일(할 일·당첨 확인·찾기)이 첫 화면에 오게.
export function LedgerBoard({ items, settings, today, actions, onSetting, onVerdict }: BoardProps) {
  const rows = useMemo(() => ledgerVisible(items.map(toLedgerRow), today), [items, today]);
  const [f, setF] = useState<LedgerFilter>(LEDGER_DEFAULT);
  const [viewKey, setViewKey] = useState(""); // 누른 보기 칩("" = 기본, 손으로 바꾸면 풀림)
  const [shown, setShown] = useState(LEDGER_PAGE);
  const [jump, setJump] = useState(0);
  const tableTop = useRef<HTMLDivElement>(null);
  // 할 일 종류를 누르면 걸러진 표로 바로 내려간다(그린 뒤에 — 그리는 중 스크롤하면 중간에 멈춤)
  useEffect(() => {
    if (jump) tableTop.current?.scrollIntoView({ block: "start" });
  }, [jump]);
  const set = (patch: Partial<LedgerFilter>, keepView = false) => {
    setF((prev) => ({ ...prev, ...patch }));
    if (!keepView) setViewKey("");
    setShown(LEDGER_PAGE);
  };
  const reset = () => {
    setF(LEDGER_DEFAULT);
    setViewKey("");
    setShown(LEDGER_PAGE);
  };
  const view = ledgerView(rows, f, today);
  // 상태가 없는 항목(웹에서 직접 넣은 항목 등)은 상태 칩에 걸리지 않아 표 아래 단순 카드로 보인다
  const others = rows.filter((r) => !LEDGER_STATUSES.includes(r.status));
  const statusCount = countBy(rows, LEDGER_CHIP_STATUSES, (r, s) => r.status === s);
  const platforms = [...new Set(rows.map((r) => r.platform).filter(Boolean))].sort();
  const sum = doneSummary(rows, today);

  // 보기 칩: 그 조건으로, 다시 누르면 기본으로
  const pick = (key: string) => {
    const v = viewKey === key ? undefined : LEDGER_VIEWS.find((x) => x.key === key);
    set({
      ...LEDGER_DEFAULT, statuses: v?.statuses ?? LEDGER_DEFAULT.statuses, when: v?.when ?? "",
      ...(v?.key === "cand" ? { sortKey: "value", sortDir: -1 } : {}), // 후보는 봇이 처리하는 순서(가치 큰 순)에 가깝게
    }, true);
    setViewKey(v?.key ?? "");
  };
  const sortBy = (k: LedgerSortKey) =>
    set({ sortKey: k, sortDir: f.sortKey === k ? (f.sortDir === 1 ? -1 : 1) : k === "title" || k === "status" ? 1 : -1 }, true);
  const sortHead = (k: LedgerSortKey, label: string) => (
    <button type="button" onClick={() => sortBy(k)} className="cursor-pointer font-semibold hover:underline" aria-label={`${label} 기준 정렬`}>
      {label}{f.sortKey === k ? (f.sortDir === 1 ? " ↑" : " ↓") : ""}
    </button>
  );

  // 지금 걸린 조건(✕ 로 하나씩 풀기). 검색어가 있으면 다른 조건은 안 쓰이니 검색만 보인다.
  const q = f.q.trim();
  const sameStatuses = (a: string[], b: string[]) => a.length === b.length && a.every((s) => b.includes(s));
  const applied: [string, () => void][] = q
    ? [[`검색 "${q}" · 다른 조건 없이 전체에서`, () => set({ q: "" }, true)]]
    : [
        ...(f.cat ? [[`할 일=${f.cat}`, () => set({ cat: "" })] as [string, () => void]] : []),
        ...(!f.cat && viewKey ? [[`보기=${LEDGER_VIEWS.find((v) => v.key === viewKey)?.label}`, reset] as [string, () => void]] : []),
        ...(!f.cat && !viewKey && !sameStatuses(f.statuses, LEDGER_DEFAULT.statuses)
          ? [[`상태=${f.statuses.join("·") || "없음"}`, () => set({ statuses: LEDGER_DEFAULT.statuses })] as [string, () => void]] : []),
        ...(f.platform ? [[`플랫폼=${f.platform}`, () => set({ platform: "" })] as [string, () => void]] : []),
        ...(f.when && !viewKey ? [[`기간=${LEDGER_WHEN.find(([v]) => v === f.when)?.[1]}`, () => set({ when: "" })] as [string, () => void]] : []),
      ];
  const chipsIdle = !!q || !!f.cat; // 검색어나 할 일 종류가 상태 칩을 덮는 중

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={f.q}
          placeholder="검색 — 상태·기간 상관없이 전체에서"
          aria-label="검색"
          onChange={(e) => set({ q: e.target.value }, true)}
          className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
        />
        <details className="relative">
          <summary className={cn("flex h-10 cursor-pointer list-none items-center rounded-md border px-3 text-sm hover:bg-muted [&::-webkit-details-marker]:hidden", applied.length > 0 && !q && "border-foreground")}>
            필터 ▾
          </summary>
          <div className="absolute right-0 z-20 mt-1 w-[min(36rem,calc(100vw-2rem))] space-y-3 rounded-lg border bg-popover p-3 shadow-lg">
            <div className={cn(chipsIdle && "opacity-50")}>
              <Chips
                label="상태"
                options={LEDGER_CHIP_STATUSES.map((s) => ({ value: s, count: statusCount[s] }))}
                isOn={(s) => !chipsIdle && f.statuses.includes(s)}
                onToggle={(s) => set({ cat: "", q: "", statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s] })}
              />
              {chipsIdle && <p className="mt-1 text-xs text-muted-foreground">{q ? "검색 중이라" : `할 일 "${f.cat}"이 걸려 있어`} 상태는 쓰지 않아요</p>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <SelectBox label="플랫폼" value={f.platform} options={[["", "플랫폼 전체"], ...platforms.map((p): [string, string] => [p, p])]} onChange={(platform) => set({ platform })} />
              <SelectBox label="기간" value={f.when} options={LEDGER_WHEN} onChange={(when) => set({ when })} />
            </div>
          </div>
        </details>
        <LedgerSettings now={settings.now} req={settings.req} onSetting={onSetting} />
      </div>
      <div className="flex items-center gap-x-4 gap-y-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&_[role=group]]:flex-nowrap max-md:[&_*]:shrink-0 max-md:[&_*]:whitespace-nowrap md:flex-wrap">
        <Chips
          label="보기"
          options={[{ value: "", label: "기본" }, ...LEDGER_VIEWS.map((v) => ({ value: v.key, label: v.label, count: v.count(rows, today) }))]}
          isOn={(k) => !q && !f.cat && viewKey === k && (k !== "" || applied.length === 0)}
          onToggle={pick}
        />
        <span className="text-xs whitespace-nowrap text-muted-foreground">응모 오늘 {sum.today} · 7일 {sum.week} · 전체 {sum.total}</span>
      </div>
      <TodoSection
        groups={todoGroups(rows, today)}
        cat={f.cat}
        today={today}
        onCat={(cat) => {
          set({ cat: f.cat === cat ? "" : cat, q: "" });
          if (f.cat !== cat) setJump((n) => n + 1);
        }}
        onMark={actions.onMark}
      />
      <div ref={tableTop} className="flex scroll-mt-4 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {applied.length > 0 && <span className="text-muted-foreground">적용 중</span>}
        {applied.map(([label, clear]) => (
          <span key={label} className="inline-flex items-center rounded-full bg-muted py-0.5 pl-2.5 text-xs">
            {label}
            <button type="button" onClick={clear} aria-label={`${label} 풀기`} className="cursor-pointer px-2 text-sm leading-none">✕</button>
          </span>
        ))}
        <span className="tabular-nums"><b>{view.length.toLocaleString("ko-KR")}</b>건 <span className="text-muted-foreground">/ {rows.length.toLocaleString("ko-KR")}</span></span>
        {applied.length > 0 && <Button size="sm" variant="link" onClick={reset} className="cursor-pointer">모두 해제</Button>}
      </div>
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
                  {rows.length
                    ? <>{applied.map(([l]) => l).join(" · ")} 조건에 맞는 응모가 없어요. <Button size="sm" variant="link" onClick={reset} className="cursor-pointer">모두 해제</Button></>
                    : "아직 기록이 없어요. 첫 동기화 뒤에 채워집니다."}
                </td>
              </tr>
            )}
            {view.slice(0, shown).map((r) => <LedgerRowView key={r.item.id} row={r} today={today} actions={actions} onVerdict={onVerdict} />)}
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
// 변경 이력을 펼치면 바로 아래 행(모바일은 카드 아래에 붙은 칸)에 타임라인을 보인다.
function LedgerRowView({ row: r, today, actions, onVerdict }: { row: LedgerRow; today: string; actions: OwnerActions; onVerdict: OnVerdict }) {
  const [open, setOpen] = useState(false);
  const judged = r.owner.win === "당첨" || r.owner.win === "낙첨";
  const endD = dday(r.end, today);
  const resultD = dday(r.result, today);
  return (
    <>
      <tr className={cn("border-t align-top [&>td]:px-2 [&>td]:py-2 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:border max-md:bg-card max-md:p-3 max-md:[&>td]:p-0", open ? "max-md:rounded-t-lg" : "max-md:mb-2 max-md:rounded-lg")}>
        <td className="max-md:block md:min-w-44">
          <a href={sutoUrl(r)} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium hover:underline">{r.title || r.wrId}</a>
          <div className="text-xs text-muted-foreground">
            {r.host}
            {isHttps(r.link) && <> · <a href={r.link} target="_blank" rel="noopener noreferrer" className="cursor-pointer text-primary hover:underline">응모 페이지 ↗</a></>}
          </div>
          <Button size="xs" variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="mt-1.5 cursor-pointer">
            {open ? "변경 이력 접기" : "변경 이력"}
          </Button>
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
          {judged ? (
            <>
              <div className="text-xs font-medium text-primary">오너 {r.owner.win}{r.owner.why && ` · ${r.owner.why}`}{r.owner.due && ` · 기한 ${r.owner.due}`}</div>
              {/* 오너 판정이 봇 판정보다 먼저 — 봇 판정은 흐리게, 봇이 찾은 수령 기한은 오너가 정한 판정과 어긋날 수 있어 숨김 */}
              {r.winState && <div className="text-xs text-muted-foreground">봇 판정 {r.winState}</div>}
            </>
          ) : (
            <>
              {r.winState && <div className="text-xs text-primary">{r.winState}{r.winWhy ? ` · ${r.winWhy}` : ""}</div>}
              {r.winDue && <div className="text-xs font-semibold text-destructive">수령 기한 {r.winDue}</div>}
              {r.winLook && <div className="text-xs text-muted-foreground">확인한 곳: {r.winLook}</div>}
            </>
          )}
          {r.task && <div className="text-xs text-muted-foreground">{r.task}</div>}
          {r.what && <p className="line-clamp-2 text-xs" title={r.what}>{r.what}</p>}
          <LedgerDecision row={r} today={today} onMark={actions.onMark} />
          {canJudge(r) && <LedgerVerdict row={r} onVerdict={onVerdict} />}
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
      {open && (
        <tr className="border-t max-md:mb-2 max-md:block max-md:rounded-b-lg max-md:border max-md:border-t-0">
          <td colSpan={8} className="bg-muted/40 px-6 pt-4 pb-2 max-md:block max-md:rounded-b-lg max-md:px-3">
            <ItemHistory item={r.item} />
          </td>
        </tr>
      )}
    </>
  );
}

// ledger.html:275-311 오너 할 일: 종류별 한 줄 목록. 줄마다 바로 결정(표까지 안 가도 됨), 종류를 누르면 아래 표가 그 종류만.
// 이미 고른 건(다음 회차 대기)은 흐리게 따로 세고 일괄 결정에서 뺀다. 일괄은 두 번 눌러야 실행.
function TodoSection({ groups, cat, today, onCat, onMark }: {
  groups: [string, LedgerRow[]][];
  cat: string;
  today: string;
  onCat: (cat: string) => void;
  onMark: OwnerActions["onMark"];
}) {
  const [armed, setArmed] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!groups.length) return null;
  const waiting = (r: LedgerRow) => !!r.item.mark?.status && r.item.mark.req_state === "대기";
  const all = groups.flatMap(([, rs]) => rs);
  const pend = all.filter(waiting).length;
  const mark = async (rs: LedgerRow[], status: Decision) => {
    setBusy(true);
    const errs = await Promise.all(rs.map((r) => onMark(r.item.id, { status, memo: "" })));
    setError(errs.find(Boolean) ?? null);
    setBusy(false);
  };
  const bulk = (k: string, rs: LedgerRow[], status: Decision) => {
    const id = `${k}|${status}`;
    if (armed !== id) {
      setArmed(id);
      setTimeout(() => setArmed((a) => (a === id ? "" : a)), 4000);
      return;
    }
    setArmed("");
    void mark(rs, status);
  };
  const btn = "cursor-pointer max-md:h-9";
  return (
    <section aria-label="오너 할 일" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/60 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/20">
      <div className="flex items-center gap-2 max-md:overflow-x-auto max-md:[scrollbar-width:none]">
        <h2 className="font-semibold whitespace-nowrap">오너 할 일 남은 <span className="tabular-nums">{all.length - pend}</span></h2>
        {pend > 0 && <span className="text-xs whitespace-nowrap text-muted-foreground">· 대기 {pend}(다음 회차에 처리)</span>}
        {groups.map(([k, rs]) => (
          <button
            key={k}
            type="button"
            aria-pressed={cat === k}
            onClick={() => onCat(k)}
            className={cn("min-h-8 cursor-pointer rounded-full border px-3 whitespace-nowrap", cat === k ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted")}
          >
            {k} <span className="font-mono text-xs opacity-70">{rs.length}</span>
          </button>
        ))}
      </div>
      {groups.map(([k, rs]) => {
        const left = rs.filter((r) => !waiting(r));
        return (
          <div key={k} className="border-t border-dashed border-amber-300 pt-1.5 first-of-type:border-0 dark:border-amber-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <b>{k}</b> <span className="text-muted-foreground tabular-nums">{rs.length}</span>
              {left.length > 1 && (
                <span className="ml-auto flex gap-1">
                  {(["skip", "did"] as const).map((d) => (
                    <Button key={d} size="sm" variant={armed === `${k}|${d}` ? "destructive" : "outline"} disabled={busy} onClick={() => bulk(k, left, d)} className={btn}>
                      {armed === `${k}|${d}` ? `${left.length}건 확정 — 한 번 더` : `남은 ${left.length}건 전부 ${d === "skip" ? "안 할래요" : "내가 했어요"}`}
                    </Button>
                  ))}
                </span>
              )}
            </div>
            <ul>
              {rs.map((r) => {
                const w = waiting(r);
                return (
                  <li key={r.item.id} className={cn("flex min-h-9 flex-wrap items-center gap-x-2 pl-2 max-md:py-1", w && "opacity-50")}>
                    <a href={sutoUrl(r)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 cursor-pointer truncate hover:underline max-md:basis-full">
                      {r.title || r.wrId} ↗
                    </a>
                    <span className="text-xs whitespace-nowrap text-muted-foreground">
                      {w ? `대기 · ${DECISION_LABELS[r.item.mark!.status as Decision] ?? r.item.mark!.status}` : `마감 ${dday(r.end, today) || mmdd(r.end)}`}
                    </span>
                    {!w && (
                      <span className="flex gap-1 max-md:ml-auto">
                        {(decisionsFor(r, today) ?? []).map(([d, text]) => (
                          <Button key={d} size="sm" variant="outline" disabled={busy} onClick={() => mark([r], d)} className={btn}>{d === "bot" ? "봇" : text}</Button>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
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

// 오너 판정: 응모한 행에 접어 둔다. 바로 화면 상태가 되고, 자동화는 덮지 않고 다음 회차에 슈투 응모함 칸을 맞춘다.
function LedgerVerdict({ row: r, onVerdict }: { row: LedgerRow; onVerdict: OnVerdict }) {
  const [why, setWhy] = useState(r.owner.why);
  const [due, setDue] = useState(r.owner.due);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (win: SutoVerdictInput["win"]) => {
    setBusy(true);
    setError(await onVerdict(r.item.id, { win, why: why.trim(), due: due.trim() }));
    setBusy(false);
  };
  const input = "min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-xs";
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:underline">
        판정 바꾸기{r.owner.win && ` · 지금 오너 ${r.owner.win}`}{!r.synced && " · 다음 회차에 슈투 응모함도 맞춰요"}
      </summary>
      <div className="mt-1 space-y-1.5 rounded-md bg-muted/50 p-2">
        <div className="flex gap-1">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="근거 (예: 인스타 DM 안내)" aria-label="판정 근거" className={input} />
          <input value={due} onChange={(e) => setDue(e.target.value)} placeholder="회신 기한" aria-label="회신 기한" className={input} />
        </div>
        <div className="flex flex-wrap gap-1">
          {VERDICTS.map((v) => (
            <Button key={v} size="xs" variant={r.owner.win === v ? "default" : "outline"} aria-pressed={r.owner.win === v} disabled={busy} onClick={() => save(v)} className="cursor-pointer">
              {v === "미정" ? "미정 (봇 판정으로)" : v}
            </Button>
          ))}
        </div>
        {error && <p className="text-destructive">{error}</p>}
      </div>
    </details>
  );
}

// ledger.html:395-454 설정 스위치·다음 인스타 묶음. suto/req 만 쓰고 suto/now(자동화가 씀)는 읽기만 한다.
// 반영 전 요청은 "다음 회차에 …"로 보인다.
function LedgerSettings({ now: nowValue, req: reqValue, onSetting }: { now: unknown; req: unknown; onSetting: OnSetting }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = ledgerNowOf(nowValue);
  if (!now) return <p className="text-sm text-muted-foreground">설정은 다음 회차부터 보여요</p>;
  const req = ledgerReqOf(reqValue);
  const at = new Date();
  const write = async (key: string, v: unknown) => {
    setBusy(true);
    setError(await onSetting("req", { ...req, [key]: { v, at: new Date().toISOString() } }));
    setBusy(false);
  };
  const pendingIg = igPending(now, req);
  const shiftIg = (delta: number) => write("ig_next", igShifted(now, req, Math.floor(new Date().getTime() / 1000), delta));

  // 매일 안 바꾸니 접어 두고, 접힌 글에 인스타 상태·다음 묶음·반영 대기만
  const ig = switchState("ig_paused", now, req);
  const anyPending = pendingIg !== null || LEDGER_SWITCHES.some(([key]) => switchState(key, now, req).pending);
  const next = ig.on ? igNextText(now, at).split(" · ").find((s) => s.startsWith("다음 묶음")) : "";
  return (
    <details className="relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-1 rounded-md border px-3 text-sm whitespace-nowrap hover:bg-muted [&::-webkit-details-marker]:hidden">
        ⚙<span className="max-sm:hidden"> 인스타 {ig.on ? "켜짐" : "꺼짐"}{next ? ` · ${next.replace("다음 묶음", "다음")}` : ""}</span>
        {anyPending && <span className="size-2 rounded-full bg-amber-500" aria-label="반영 대기 있음" />}
      </summary>
    <section aria-label="설정 — 바꾸면 다음 회차에 반영" className="absolute right-0 z-20 mt-1 flex w-[min(36rem,calc(100vw-2rem))] flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-popover p-3 text-sm shadow-lg">
      {LEDGER_SWITCHES.map(([key, label, tip]) => {
        const { on, pending } = switchState(key, now, req);
        const why = typeof now.ig_why === "string" && now.ig_why ? ` · ${now.ig_why}` : "";
        const state = pending
          ? `다음 회차에 ${on ? "켜져요" : "꺼져요"}`
          : on ? `켜짐${key === "ig_paused" ? igNextText(now, at) : ""}` : `꺼짐${key === "ig_paused" ? why : ""}`;
        return (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={on}
            title={tip || undefined}
            disabled={busy}
            onClick={() => write(key, on)} // 켜짐(값 false) → true 로
            className="flex min-h-8 cursor-pointer items-center gap-2 rounded-full border px-3 hover:bg-muted"
          >
            <span className={cn("relative h-4 w-7 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/40")}>
              <span className={cn("absolute top-0.5 size-3 rounded-full bg-background transition-all", on ? "left-3.5" : "left-0.5")} />
            </span>
            {label}
            <span className={cn("text-xs", pending ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{state}</span>
          </button>
        );
      })}
      <span className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => shiftIg(-IG_STEP)} className="cursor-pointer">30분 당기기</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => shiftIg(IG_STEP)} className="cursor-pointer">30분 미루기</Button>
        {pendingIg !== null && (
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">다음 회차(정각)에 {igPendingText(pendingIg, at)}</span>
        )}
      </span>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </section>
    </details>
  );
}
