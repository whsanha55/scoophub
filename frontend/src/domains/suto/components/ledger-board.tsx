"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { TONE, isHttps, noteRows, textLines, toneOf } from "../lib/board";
import {
  DECISION_LABELS, DROP_CATS, HOW_CATS, IG_STEP, INSTA, NOT_INSTA, VERDICTS, canJudge, catOf, LEDGER_DEFAULT, LEDGER_PAGE, LEDGER_SORT, LEDGER_STATUSES, LEDGER_SWITCHES, LEDGER_VIEW_SORTS,
  LEDGER_WHEN, announceText, dday, decisionsFor, howCats, overdue, igNextText, igPending, igPendingText, igShifted, isRedo, ledgerNowOf, ledgerReqOf, ledgerSortOf, ledgerView,
  switchState, titleUrl, todoGroups, toLedgerRow, withBotOrder, type Decision, type LedgerFilter, type LedgerRow, type LedgerSortKey,
} from "../lib/ledger";
import type { SutoBoardSummary, SutoItem, SutoItemQuery, SutoVerdictInput } from "../types";
import { ItemActions } from "./action-list";
import { ItemHistory } from "./item-history";
import { PlainCard, type OnSetting, type OwnerActions } from "./item-card";
import { Chips, ItemId, SelectBox, Stats } from "./parts";

interface BoardProps {
  items: SutoItem[];
  summary: SutoBoardSummary | null;
  current: string; // 받은 행의 보기(상태 칩·검색으로 받았으면 "")
  onQuery: (query: SutoItemQuery) => void;
  settings: Record<string, unknown>;
  today: string;
  actions: OwnerActions;
  onSetting: OnSetting;
  onVerdict: OnVerdict;
}

type OnVerdict = (id: number, input: SutoVerdictInput) => Promise<string | null>;

const mmdd = (s: string) => (s ? s.slice(5, 10).replace("-", ".") : "–");
const atText = (s: string) => (s ? s.slice(5, 16).replace("-", ".") : "–");
const howTone = (s: string) => toneOf(s.split(" ")[0]); // "개별 · 문자"·"개별 문자" → 개별의 색
const SEARCH_DELAY_MS = 300;

// 응모 장부(오너 전용): 오너 할 일(서버 기본 보기)이 기본, 마감 가까운 순. 60건씩 더 보기.
// 보기·상태 칩·검색은 누를 때 그 행만 서버에서 받고(건수는 요약 API), 플랫폼·수집한 곳·기간·종류·정렬은 받은 행 안에서 거른다.
// 위에서부터 요약 숫자·검색·보기·플랫폼·수집한 곳(오너 할 일 보기면 종류 칩·일괄 결정) → 적용 중인 조건 → 표. 결정은 표 행에서.
export function LedgerBoard({ items, summary, current, onQuery, settings, today, actions, onSetting, onVerdict }: BoardProps) {
  const rows = useMemo(() => withBotOrder(items.map(toLedgerRow), settings.order), [items, settings.order]);
  const [f, setF] = useState<LedgerFilter>(LEDGER_DEFAULT);
  const [viewKey, setViewKey] = useState(""); // 누른 보기("" = 서버 기본 보기)
  const [typed, setTyped] = useState(""); // 검색 입력. 멈추면 f.q 로 옮겨 서버에 묻는다
  const [shown, setShown] = useState(LEDGER_PAGE);
  const views = summary?.views ?? [];
  const activeView = viewKey || views[0]?.key || "";
  const q = f.q.trim();

  // 서버 조회 조건: 검색 > 상태 칩 > 보기
  const queryKey = JSON.stringify(q ? { q } : f.statuses.length ? { status: f.statuses.join(",") } : viewKey ? { view: viewKey } : {});
  useEffect(() => onQuery(JSON.parse(queryKey) as SutoItemQuery), [queryKey, onQuery]);
  useEffect(() => {
    const t = setTimeout(() => {
      setF((prev) => (prev.q === typed ? prev : { ...prev, q: typed }));
      setShown(LEDGER_PAGE);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [typed]);

  const set = (patch: Partial<LedgerFilter>) => {
    setF((prev) => ({ ...prev, ...patch }));
    setShown(LEDGER_PAGE);
  };
  const reset = () => {
    setF(LEDGER_DEFAULT);
    setViewKey("");
    setTyped("");
    setShown(LEDGER_PAGE);
  };
  const view = ledgerView(rows, f, today);
  // 상태가 없는 항목(웹에서 직접 넣은 항목 등)은 기타 보기로 받아 표 아래 단순 카드로 보인다
  const others = rows.filter((r) => !LEDGER_STATUSES.includes(r.status));
  // 고른 플랫폼이 이 보기에 없어도 선택 상자가 "전체"로 보이지 않게 넣어 둔다
  const platforms = [...new Set([INSTA, f.platform, ...rows.map((r) => r.platform)])].filter((p) => p && p !== NOT_INSTA).sort();
  const anyPlatform = ledgerView(rows, { ...f, platform: "" }, today);
  const instaCount = anyPlatform.filter((r) => r.platform === INSTA).length;
  const anySrc = ledgerView(rows, { ...f, src: "" }, today);
  const srcs = [...new Set([f.src, ...anySrc.map((r) => r.src)])].filter(Boolean).sort(); // 고른 곳은 0건이어도 남긴다
  const anyHow = ledgerView(rows, { ...f, how: "" }, today);
  const anyCat = ledgerView(rows, { ...f, cat: "" }, today);
  const [sortKey, sortDir] = ledgerSortOf(rows, f);
  const hasOrder = rows.some((r) => r.order !== null);

  // 보기 칩: 그 보기를 받고 그 보기의 정렬로, 켜진 것을 다시 누르면 기본 보기로
  const pick = (key: string) => {
    const next = viewKey === key ? "" : key;
    const [sortKey, sortDir] = LEDGER_VIEW_SORTS[next || views[0]?.key] ?? LEDGER_SORT;
    setViewKey(next);
    setTyped("");
    set({ statuses: [], cat: "", how: "", q: "", sortKey, sortDir });
  };
  const toggleStatus = (s: string) => {
    setTyped("");
    set({ cat: "", how: "", q: "", statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s] });
  };
  // 검색 중에는 다른 조건을 안 쓰니, 플랫폼·수집한 곳을 고르면 검색을 푼다(보기·상태 칩과 같게)
  const setPlatform = (platform: string) => {
    setTyped("");
    set({ q: "", platform });
  };
  const setSrc = (src: string) => {
    setTyped("");
    set({ q: "", src });
  };
  const sortBy = (k: LedgerSortKey) =>
    set({ sortKey: k, sortDir: sortKey === k ? (sortDir === 1 ? -1 : 1) : k === "order" || k === "title" || k === "status" ? 1 : -1 });
  const sortHead = (k: LedgerSortKey, label: string) => (
    <button type="button" onClick={() => sortBy(k)} className="cursor-pointer font-semibold hover:underline" aria-label={`${label} 기준 정렬`}>
      {label}{sortKey === k ? (sortDir === 1 ? " ↑" : " ↓") : ""}
    </button>
  );

  // 지금 걸린 조건(✕ 로 하나씩 풀기). 검색어가 있으면 다른 조건은 안 쓰이니 검색만 보인다.
  const applied: [string, () => void][] = q
    ? [[`검색 "${q}" · 다른 조건 없이 전체에서`, () => { setTyped(""); set({ q: "" }); }]]
    : [
        ...(f.statuses.length
          ? [[`상태=${f.statuses.join("·")}`, () => set({ statuses: [] })] as [string, () => void]]
          : viewKey ? [[`보기=${views.find((v) => v.key === viewKey)?.label ?? viewKey}`, () => pick(viewKey)] as [string, () => void]] : []),
        ...(f.cat ? [[`${current === "drop" ? "사유" : "종류"}=${f.cat}`, () => set({ cat: "" })] as [string, () => void]] : []),
        ...(f.how ? [[`구분=${f.how}`, () => set({ how: "" })] as [string, () => void]] : []),
        ...(f.platform ? [[`플랫폼=${f.platform}`, () => set({ platform: "" })] as [string, () => void]] : []),
        ...(f.src ? [[`수집=${f.src}`, () => set({ src: "" })] as [string, () => void]] : []),
        ...(f.when ? [[`기간=${LEDGER_WHEN.find(([v]) => v === f.when)?.[1]}`, () => set({ when: "" })] as [string, () => void]] : []),
      ];
  const stats = summary?.stats ?? [];

  return (
    <div className="space-y-3">
      {stats.length > 0 && <Stats tiles={stats} />}
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={typed}
          placeholder="검색(글자·#번호) — 상태·기간 상관없이 전체에서"
          aria-label="검색"
          onChange={(e) => setTyped(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
        />
        <details className="relative">
          <summary className={cn("flex h-10 cursor-pointer list-none items-center rounded-md border px-3 text-sm hover:bg-muted [&::-webkit-details-marker]:hidden", applied.length > 0 && !q && "border-foreground")}>
            필터 ▾
          </summary>
          <div className="absolute right-0 z-20 mt-1 w-[min(36rem,calc(100vw-2rem))] space-y-3 rounded-lg border bg-popover p-3 shadow-lg">
            <div className={cn(q && "opacity-50")}>
              <Chips
                label="상태"
                options={(summary?.statuses ?? []).map((s) => ({ value: s.key, label: s.label, count: s.count, tone: TONE[s.label] }))}
                isOn={(s) => !q && f.statuses.includes(s)}
                onToggle={toggleStatus}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {q ? "검색 중이라 상태는 쓰지 않아요" : "상태를 고르면 보기 대신 그 상태 전체를 받아요"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <SelectBox label="플랫폼" value={f.platform} options={[["", "플랫폼 전체"], [NOT_INSTA, NOT_INSTA], ...platforms.map((p): [string, string] => [p, p])]} onChange={setPlatform} />
              <SelectBox label="기간" value={f.when} options={LEDGER_WHEN} onChange={(when) => set({ when })} />
            </div>
          </div>
        </details>
        <LedgerSettings now={settings.now} req={settings.req} onSetting={onSetting} />
      </div>
      <div className="flex items-center gap-x-4 gap-y-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&_[role=group]]:flex-nowrap max-md:[&_*]:shrink-0 max-md:[&_*]:whitespace-nowrap md:flex-wrap">
        <Chips
          label="보기"
          options={views.map((v) => ({ value: v.key, label: v.label, count: v.count, tone: TONE[v.label], strong: v.key === "wonask" && v.count > 0 }))} // 당첨 확인이 가장 급함
          isOn={(k) => !q && !f.statuses.length && activeView === k}
          onToggle={pick}
        />
      </div>
      <div className="max-md:[&_button]:min-h-10">
        <Chips
          label="플랫폼"
          options={[
            { value: "", label: "전체", count: q ? undefined : anyPlatform.length },
            { value: INSTA, label: "인스타", count: q ? undefined : instaCount },
            { value: NOT_INSTA, count: q ? undefined : anyPlatform.length - instaCount },
          ]}
          isOn={(p) => !q && f.platform === p}
          onToggle={setPlatform}
        />
      </div>
      <div className="max-md:[&_button]:min-h-10">
        <Chips
          label="수집"
          options={[
            { value: "", label: "전체", count: q ? undefined : anySrc.length },
            ...srcs.map((s) => ({ value: s, count: q ? undefined : anySrc.filter((r) => r.src === s).length })),
          ]}
          isOn={(s) => !q && f.src === s}
          onToggle={setSrc}
        />
      </div>
      {/* 일괄 결정이 플랫폼·수집한 곳·기간으로 가려진 건까지 처리하지 않게, 보이는 행으로만 묶는다 */}
      {current === "todo" && !q && (
        <TodoBar groups={todoGroups(anyCat)} cat={f.cat} onCat={(cat) => set({ cat: f.cat === cat ? "" : cat })} onMark={actions.onMark} />
      )}
      {current === "drop" && !q && (
        <div className="max-md:[&_button]:min-h-10">
          <Chips
            label="사유"
            options={DROP_CATS.map(([c]) => ({ value: c, count: anyCat.filter((r) => catOf(r) === c).length }))}
            isOn={(c) => f.cat === c}
            onToggle={(c) => set({ cat: f.cat === c ? "" : c })}
          />
        </div>
      )}
      {current === "wait" && !q && (
        <div className="max-md:[&_button]:min-h-10">
          <Chips
            label="구분"
            options={HOW_CATS.map((c) => ({ value: c, count: anyHow.filter((r) => howCats(r).includes(c)).length, tone: howTone(c) }))}
            isOn={(c) => f.how === c}
            onToggle={(c) => set({ how: f.how === c ? "" : c })}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {applied.length > 0 && <span className="text-muted-foreground">적용 중</span>}
        {applied.map(([label, clear]) => (
          <span key={label} className="inline-flex items-center rounded-full bg-muted py-0.5 pl-2.5 text-xs">
            {label}
            <button type="button" onClick={clear} aria-label={`${label} 풀기`} className="cursor-pointer px-2 text-sm leading-none">✕</button>
          </span>
        ))}
        <span className="tabular-nums"><b>{view.length.toLocaleString("ko-KR")}</b>건 <span className="text-muted-foreground">/ {rows.length.toLocaleString("ko-KR")}</span></span>
        {applied.length > 0 && <Button size="sm" variant="link" onClick={reset} className="cursor-pointer">모두 해제</Button>}
        {hasOrder && sortKey !== "order" && <Button size="sm" variant="outline" onClick={() => sortBy("order")} className="cursor-pointer max-md:h-9">봇 순서로 정렬</Button>}
      </div>
      {/* 표의 최소 폭이 바깥(사이드바 옆 본문)을 밀어 페이지가 넘치지 않게, 폭 계산에서 빼고 이 안에서만 가로 스크롤한다 */}
      <div className="md:overflow-x-auto md:rounded-lg md:border md:[contain:inline-size]">
        <table className="w-full text-sm max-md:block">
          <thead className="bg-muted text-left max-md:hidden">
            <tr className="[&>th]:px-2 [&>th]:py-2 [&>th]:whitespace-nowrap">
              <th>{hasOrder ? sortHead("order", "봇 순서") : "#"}</th>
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
                <td colSpan={9} className="p-8 text-center text-muted-foreground max-md:block">
                  {rows.length
                    ? <>{applied.map(([l]) => l).join(" · ")} 조건에 맞는 응모가 없어요. <Button size="sm" variant="link" onClick={reset} className="cursor-pointer">모두 해제</Button></>
                    : q ? `"${q}"에 맞는 응모가 없어요.` : "이 보기에 해당하는 응모가 없어요."}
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

const NOTE_TONE: Record<string, Tone> = { "할 일": "orange", 주의: "pink", "한 일": "green", "남긴 글": "blue", 판정: "purple" };

// 한 일·남긴 글 칸의 한 항목: 왼쪽 색 라벨, 오른쪽 내용. 색 없는 항목(이유·발표·확인)은 흐리게
function NoteRow({ label, text }: { label: string; text: string }) {
  const tone = NOTE_TONE[label];
  return (
    <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-2">
      <Badge variant={tone ?? "gray"} className="w-full justify-center">{label}</Badge>
      <LinkedText text={text} className={tone ? "space-y-1 text-sm leading-5" : "text-xs leading-5 text-muted-foreground"} />
    </div>
  );
}

// 줄을 나누고 주소는 바로 눌리게
function LinkedText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("wrap-anywhere", className)}>
      {textLines(text).map((line, i) => (
        <p key={i}>
          {line.map((p, j) => p.href
            ? <a key={j} href={p.href} title={p.href} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium text-tone-blue-fg underline underline-offset-2">{p.text} ↗</a>
            : p.text)}
        </p>
      ))}
    </div>
  );
}

// ledger.html:345-359. 760px 아래에서는 표 행이 카드가 된다(ledger.html:129-139).
// 변경 이력이나 행동 기록을 펼치면 바로 아래 행(모바일은 카드 아래에 붙은 칸)에 타임라인을 보인다.
function LedgerRowView({ row: r, today, actions, onVerdict }: { row: LedgerRow; today: string; actions: OwnerActions; onVerdict: OnVerdict }) {
  const [open, setOpen] = useState<"" | "history" | "actions">("");
  const toggle = (panel: "history" | "actions") => setOpen((o) => (o === panel ? "" : panel));
  const judged = r.owner.win === "당첨" || r.owner.win === "낙첨";
  const endD = dday(r.end, today);
  const endSoon = endD === "오늘" || /^D-[1-3]$/.test(endD); // 마감 3일 안: 주황
  const resultD = dday(r.result, today);
  const late = overdue(r, today);
  const href = titleUrl(r);
  const announce = announceText(r.announce, r.result);
  const resultText = !r.result && r.announce.startsWith("미정 ") ? "미정" : mmdd(r.result);
  const lateText = late && `발표일 ${late}일 지남${r.annEst ? "(마감+14일 추정)" : ""}`;
  return (
    <>
      <tr className={cn("border-t align-top [&>td]:px-2 [&>td]:py-2 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:border max-md:bg-card max-md:p-3 max-md:[&>td]:p-0", open ? "max-md:rounded-t-lg" : "max-md:mb-2 max-md:rounded-lg")}>
        <td className="max-md:col-span-2">
          <ItemId item={r.item} />
          {r.order !== null && <span className="text-xs whitespace-nowrap tabular-nums md:block">봇 {r.order}번째</span>}
        </td>
        <td className="max-md:block md:min-w-44">
          {href
            ? <a href={href} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium hover:underline">{r.title || r.wrId}</a>
            : <span className="font-medium">{r.title || r.wrId}</span>}
          <div className="text-xs text-muted-foreground">
            {r.host}
            {isHttps(r.link) && <> · <a href={r.link} target="_blank" rel="noopener noreferrer" className="cursor-pointer text-primary hover:underline">응모 페이지 ↗</a></>}
          </div>
          <div className="text-xs text-muted-foreground">수집: {r.src}</div>
          <span className="mt-1.5 flex gap-1">
            <Button size="xs" variant="outline" aria-expanded={open === "history"} onClick={() => toggle("history")} className="cursor-pointer">
              {open === "history" ? "변경 이력 접기" : "변경 이력"}
            </Button>
            <Button size="xs" variant="outline" aria-expanded={open === "actions"} onClick={() => toggle("actions")} className="cursor-pointer">
              {open === "actions" ? "행동 기록 접기" : `행동 기록${r.item.action_count ? ` ${r.item.action_count}` : ""}`}
            </Button>
          </span>
        </td>
        <td className="whitespace-nowrap text-xs text-muted-foreground max-md:hidden">{r.platform || "–"}</td>
        <td className="max-md:col-span-2 max-md:block md:max-w-52 md:min-w-36">
          {r.prize || "–"}
          {r.winners && <span className="text-muted-foreground"> · {r.winners}명</span>}
          {r.value !== null
            ? <span className="block text-xs tabular-nums">1인당 약 {r.value.toLocaleString("ko-KR")}원</span>
            : (r.status === "후보" || isRedo(r, today)) && <span className="block text-xs text-muted-foreground">가치 추정 전</span>}
        </td>
        <td className="max-md:col-span-2 max-md:block md:w-[45%] md:min-w-80">
          {judged ? (
            <>
              <div className="text-xs font-medium text-primary">오너 {r.owner.win}{r.owner.why && ` · ${r.owner.why}`}{r.owner.due && ` · 기한 ${r.owner.due}`}</div>
              {/* 오너 판정이 봇 판정보다 먼저 — 봇 판정은 흐리게, 봇이 찾은 수령 기한은 오너가 정한 판정과 어긋날 수 있어 숨김 */}
              {r.winState && <div className="text-xs text-muted-foreground">봇 판정 {r.winState}</div>}
            </>
          ) : r.winDue && <div className="text-xs font-semibold text-destructive">수령 기한 {r.winDue}</div>}
          <div className="space-y-1.5">
            {!judged && r.winState && <NoteRow label="판정" text={r.winState + (r.winWhy ? ` · ${r.winWhy}` : "")} />}
            {r.task && <NoteRow label="한 일" text={r.task} />}
            {noteRows(r.what, r.status === "버림" ? "이유" : "남긴 글").map((n, i) => <NoteRow key={i} {...n} />)}
            {announce && <NoteRow label="발표" text={announce + (r.status === "후보" ? " (응모 때 확인)" : "")} />}
            {!judged && (r.winLook || r.winSeen) && <NoteRow label="확인" text={[r.winLook, r.winSeen && `마지막 확인 ${mmdd(r.winSeen)}`].filter(Boolean).join(" · ")} />}
          </div>
          <LedgerDecision row={r} today={today} onMark={actions.onMark} />
          {canJudge(r) && <LedgerVerdict row={r} onVerdict={onVerdict} />}
        </td>
        <td className="max-md:col-start-2 max-md:row-start-1 max-md:block max-md:text-right">
          <Badge variant={toneOf(r.status)}>{r.status || "–"}</Badge>
          {r.by && <span className="block text-xs text-muted-foreground">{r.by}</span>}
        </td>
        <td className="whitespace-nowrap font-mono text-xs max-md:hidden">{atText(r.at)}</td>
        <td className="whitespace-nowrap font-mono text-xs max-md:hidden">
          {endSoon ? <Badge variant="orange" className="font-mono">{mmdd(r.end)}</Badge> : mmdd(r.end)}
          {endD && <div className={cn(endSoon ? "font-semibold text-tone-orange-fg" : "text-muted-foreground")}>{endD}</div>}
        </td>
        <td className="whitespace-nowrap font-mono text-xs max-md:hidden">
          {resultText}
          {canJudge(r) && <div className="my-0.5"><Badge variant={howTone(r.how)} className="font-sans">{r.how}</Badge></div>}
          <div className="text-muted-foreground">{resultD || r.rstate}</div>
          {lateText && <div className="font-sans font-semibold whitespace-normal text-destructive">{lateText}</div>}
        </td>
        <td className="font-mono text-xs text-muted-foreground max-md:col-span-2 max-md:block md:hidden">
          응모 {atText(r.at).slice(0, 5)} · 마감 {mmdd(r.end)}{endD && ` (${endD})`} · 발표 {resultText} {canJudge(r) && <Badge variant={howTone(r.how)} className="align-middle font-sans">{r.how}</Badge>} {r.rstate}{lateText && ` · ${lateText}`}
        </td>
      </tr>
      {open && (
        <tr className="border-t max-md:mb-2 max-md:block max-md:rounded-b-lg max-md:border max-md:border-t-0">
          <td colSpan={9} className="bg-muted/40 px-6 pt-4 pb-2 max-md:block max-md:rounded-b-lg max-md:px-3">
            {open === "history" ? <ItemHistory item={r.item} /> : <ItemActions item={r.item} />}
          </td>
        </tr>
      )}
    </>
  );
}

// 오너 할 일 보기에서만: 종류 칩(누르면 표가 그 종류만)과 고른 종류의 일괄 결정(#421). 결정 하나하나는 표 행에서.
// 이미 고른 건(다음 회차 대기)은 일괄에서 뺀다. 일괄은 두 번 눌러야 실행.
function TodoBar({ groups, cat, onCat, onMark }: {
  groups: [string, LedgerRow[]][];
  cat: string;
  onCat: (cat: string) => void;
  onMark: OwnerActions["onMark"];
}) {
  const [armed, setArmed] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = (groups.find(([k]) => k === cat)?.[1] ?? []).filter((r) => !(r.item.mark?.status && r.item.mark.req_state === "대기"));
  const bulk = async (status: Decision) => {
    const id = `${cat}|${status}`;
    if (armed !== id) {
      setArmed(id);
      setTimeout(() => setArmed((a) => (a === id ? "" : a)), 4000);
      return;
    }
    setArmed("");
    setBusy(true);
    const errs = await Promise.all(left.map((r) => onMark(r.item.id, { status, memo: "" })));
    setError(errs.find(Boolean) ?? null);
    setBusy(false);
  };
  if (!groups.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Chips label="종류" options={groups.map(([k, rs]) => ({ value: k, count: rs.length, tone: TONE[k] }))} isOn={(k) => cat === k} onToggle={onCat} />
      {left.length > 1 && (
        <span className="flex gap-1">
          {(["skip", "did"] as const).map((d) => (
            <Button key={d} size="sm" variant={armed === `${cat}|${d}` ? "destructive" : "outline"} disabled={busy} onClick={() => bulk(d)} className="cursor-pointer max-md:h-9">
              {armed === `${cat}|${d}` ? `${left.length}건 확정 — 한 번 더` : `${cat} ${left.length}건 전부 ${d === "skip" ? "안 할래요" : "내가 했어요"}`}
            </Button>
          ))}
        </span>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

// ledger.html:368-379 결정 버튼: 대상 행(넘김·보류·폰 대기·후보·다시 볼 버림)에만. 고르면 다음 회차가 처리할 요청(대기)이 된다.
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
        ⚙<span className="max-sm:hidden"> 인스타 {ig.on ? "켜짐" : "꺼짐"}{next ? ` · ${next.replace("다음 묶음", "다음")}` : ""}{switchState("phone_off", now, req).on ? "" : " · 서브폰 꺼짐"}</span>
        {anyPending && <span className="size-2 rounded-full bg-tone-orange-fg" aria-label="반영 대기 있음" />}
      </summary>
    <section aria-label="설정 — 바꾸면 다음 회차에 반영" className="absolute right-0 z-20 mt-1 flex w-[min(36rem,calc(100vw-2rem))] flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-popover p-3 text-sm shadow-lg">
      {LEDGER_SWITCHES.map(([key, label, tip]) => {
        const { on, pending } = switchState(key, now, req);
        const off = key === "ig_paused" ? now.ig_why : key === "phone_off" ? now.phone_why : null; // 꺼진 이유
        const why = typeof off === "string" && off ? ` · ${off}` : "";
        const state = pending
          ? `다음 회차에 ${on ? "켜져요" : "꺼져요"}`
          : on ? `켜짐${key === "ig_paused" ? igNextText(now, at) : ""}` : `꺼짐${why}`;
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
            <span className={cn("text-xs", pending ? "font-medium text-tone-orange-fg" : "text-muted-foreground")}>{state}</span>
          </button>
        );
      })}
      <span className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => shiftIg(-IG_STEP)} className="cursor-pointer">30분 당기기</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => shiftIg(IG_STEP)} className="cursor-pointer">30분 미루기</Button>
        {pendingIg !== null && (
          <span className="text-xs font-medium text-tone-orange-fg">다음 회차(정각)에 {igPendingText(pendingIg, at)}</span>
        )}
      </span>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </section>
    </details>
  );
}
