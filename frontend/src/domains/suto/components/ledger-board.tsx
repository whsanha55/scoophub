"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { countBy, isHttps } from "../lib/board";
import {
  DECISION_LABELS, IG_STEP, LEDGER_DEFAULT, LEDGER_PAGE, LEDGER_PRESETS, LEDGER_STATUSES, LEDGER_SWITCHES, LEDGER_WHEN, dday,
  decisionsFor, igNextText, igPending, igPendingText, igShifted, isRedo, ledgerNowOf, ledgerReqOf, ledgerView, ledgerVisible,
  switchState, sutoUrl, todoGroups, toLedgerRow, type Decision, type LedgerFilter, type LedgerRow, type LedgerSortKey,
} from "../lib/ledger";
import type { SutoItem } from "../types";
import { ItemHistory } from "./item-history";
import { PlainCard, type OnSetting, type OwnerActions } from "./item-card";
import { Chips, Search, SelectBox, Stats } from "./parts";

interface BoardProps {
  items: SutoItem[];
  settings: Record<string, unknown>;
  today: string;
  actions: OwnerActions;
  onSetting: OnSetting;
}

const mmdd = (s: string) => (s ? s.slice(5, 10).replace("-", ".") : "–");
const atText = (s: string) => (s ? s.slice(5, 16).replace("-", ".") : "–");

// 응모 장부(오너 전용): 응모완료·넘김·당첨, 응모일 최신순이 기본(ledger.html:217). 60건씩 더 보기.
export function LedgerBoard({ items, settings, today, actions, onSetting }: BoardProps) {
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
      statuses: p?.statuses ?? LEDGER_DEFAULT.statuses, cat: "", when: p?.when ?? "", platform: "", q: "",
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
      <LedgerSettings now={settings.now} req={settings.req} onSetting={onSetting} />
      <Stats tiles={LEDGER_PRESETS.map((p) => ({ label: p.label, value: p.count(rows, today), pressed: preset === p.key, onClick: () => pick(p.key) }))} />
      <TodoSection groups={todoGroups(rows, today)} cat={f.cat} today={today} onCat={(cat) => set({ cat: f.cat === cat ? "" : cat })} onMark={actions.onMark} />
      <div className="space-y-2">
        <Chips
          label="상태"
          options={LEDGER_STATUSES.map((s) => ({ value: s, count: statusCount[s] }))}
          isOn={(s) => f.statuses.includes(s)}
          onToggle={(s) => set({ cat: "", statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s] })}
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
// 변경 이력을 펼치면 바로 아래 행(모바일은 카드 아래에 붙은 칸)에 타임라인을 보인다.
function LedgerRowView({ row: r, today, actions }: { row: LedgerRow; today: string; actions: OwnerActions }) {
  const [open, setOpen] = useState(false);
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

// ledger.html:275-311 오너 할 일: 종류별 묶음. 종류 이름을 누르면 아래 표가 그 종류만, 일괄 결정은 두 번 눌러야 실행.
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
  const total = groups.reduce((n, [, rs]) => n + rs.length, 0);
  const bulk = async (k: string, rs: LedgerRow[], status: Decision) => {
    const id = `${k}|${status}`;
    if (armed !== id) {
      setArmed(id);
      setTimeout(() => setArmed((a) => (a === id ? "" : a)), 4000);
      return;
    }
    setArmed("");
    setBusy(true);
    const errs = await Promise.all(rs.map((r) => onMark(r.item.id, {
      status, memo: r.item.mark?.req_state === "대기" ? r.item.mark.memo ?? "" : "",
    })));
    setError(errs.find(Boolean) ?? null);
    setBusy(false);
  };
  return (
    <section aria-label="오너 할 일 — 종류별" className="space-y-2">
      <h2 className="flex items-baseline gap-2 font-semibold">
        오너 할 일 <span className="tabular-nums">{total}</span>
        <span className="text-xs font-normal text-muted-foreground">종류를 누르면 아래 표가 그 종류만 보여요</span>
      </h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map(([k, rs]) => {
          const pend = rs.filter((r) => r.item.mark?.req_state === "대기").length;
          return (
            <div key={k} className={cn("space-y-1.5 rounded-lg border p-3 text-sm", cat === k && "border-primary bg-primary/5")}>
              <button type="button" aria-pressed={cat === k} onClick={() => onCat(k)} className="flex w-full cursor-pointer items-baseline justify-between font-semibold hover:underline">
                {k} <span className="tabular-nums">{rs.length}</span>
              </button>
              <ul className="space-y-0.5 text-xs">
                {rs.map((r) => (
                  <li key={r.item.id} className="flex justify-between gap-2">
                    <span className="truncate">{r.title}</span>
                    <span className="shrink-0 text-muted-foreground">{dday(r.end, today)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1">
                {(["skip", "did"] as const).map((d) => (
                  <Button key={d} size="xs" variant={armed === `${k}|${d}` ? "destructive" : "outline"} disabled={busy} onClick={() => bulk(k, rs, d)} className="cursor-pointer">
                    {armed === `${k}|${d}` ? `${rs.length}건 확정 — 한 번 더 누르기` : d === "skip" ? "전부 안 할래요" : "전부 내가 했어요"}
                  </Button>
                ))}
              </div>
              {pend > 0 && <p className="text-xs text-muted-foreground">{pend}건은 다음 회차에 처리돼요</p>}
            </div>
          );
        })}
      </div>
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

  return (
    <section aria-label="설정 — 바꾸면 다음 회차에 반영" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border p-3 text-sm">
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
        <Button size="xs" variant="outline" disabled={busy} onClick={() => shiftIg(-IG_STEP)} className="cursor-pointer">30분 당기기</Button>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => shiftIg(IG_STEP)} className="cursor-pointer">30분 미루기</Button>
        {pendingIg !== null && (
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">다음 회차(정각)에 {igPendingText(pendingIg, at)}</span>
        )}
      </span>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </section>
  );
}
