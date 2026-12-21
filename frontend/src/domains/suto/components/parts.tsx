"use client";

import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TONE_CLASS, TONE_DOT, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { TONE, statToneOf, toneOf, type StubInfo } from "../lib/board";
import type { SutoItem, SutoView } from "../types";

// 보드 화면이 같이 쓰는 얇은 표시 부품. 필터 상태·조건식·정렬은 보드별 파일에 둔다.

// 오너 전용 항목 번호(suto_item.id). 누르면 "[suto #N] 제목" 을 복사해 클로드에 붙여넣는다(suto-event 가 sdb.py item N 으로 조회).
export function ItemId({ item }: { item: SutoItem }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="클로드에 붙여넣을 한 줄 복사"
      onClick={async () => {
        await navigator.clipboard.writeText(`[suto #${item.id}] ${item.title || item.ext_key}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="mr-1.5 cursor-pointer font-mono text-xs font-normal text-muted-foreground hover:text-foreground"
    >
      {copied ? "복사됨" : `#${item.id}`}
    </button>
  );
}

export interface ChipOption {
  value: string;
  label?: string;
  count?: number;
  strong?: boolean; // 꺼져 있어도 눈에 띄게(급한 것)
  tone?: Tone; // 상태와 같은 이름의 칩: 앞에 그 색 점
}

// 건수 달린 칩 묶음. 한 개 고르기·여러 개 켜고 끄기 모두 isOn/onToggle 로 보드가 정한다.
export function Chips({
  label,
  options,
  isOn,
  onToggle,
}: {
  label: string;
  options: ChipOption[];
  isOn: (value: string) => boolean;
  onToggle: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-muted-foreground">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={isOn(o.value)}
          onClick={() => onToggle(o.value)}
          className={cn(
            "min-h-8 cursor-pointer rounded-full border px-3 text-sm transition-colors duration-200",
            isOn(o.value) ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted",
            o.strong && !isOn(o.value) && "border-destructive font-semibold text-destructive",
          )}
        >
          {/* 켜진 칩(검정 바탕)에서는 옅은 바탕색 점이 보인다 */}
          {o.tone && <span aria-hidden className={cn("mr-1.5 inline-block size-[7px] rounded-full align-middle", isOn(o.value) ? TONE_CLASS[o.tone] : TONE_DOT[o.tone])} />}
          {o.label ?? o.value}
          {o.count !== undefined && <span className="ml-1 font-mono text-xs opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// 보기 칩(건수는 서버가 보드 전체로 센다). 누르면 그 보기만 다시 받는다. 보기가 하나뿐이면(공개 조회) 안 보인다.
// current = 켜 보일 보기(누르면 바로), loaded = 지금 받은 행의 보기(보기마다 다른 필터는 이것으로)
export interface BoardViews {
  views: SutoView[];
  current: string;
  loaded: string;
  onView: (key: string) => void;
}

export function ViewChips({ views, current, onView }: BoardViews) {
  if (views.length < 2) return null;
  return (
    <Chips
      label="보기"
      options={views.map((v) => ({ value: v.key, label: v.label, count: v.count, tone: TONE[v.label] }))}
      isOn={(k) => k === current}
      onToggle={onView}
    />
  );
}

export interface StatTile {
  label: string;
  value: ReactNode;
  pressed?: boolean;
  onClick?: () => void;
}

// 요약 숫자 타일. 라벨마다 색 바탕(statToneOf). onClick 이 있으면 누를 수 있다(장부 프리셋).
export function Stats({ tiles }: { tiles: StatTile[] }) {
  return (
    <div className="flex flex-wrap gap-3">
      {tiles.map((t) => {
        const tone = TONE_CLASS[statToneOf(t.label)];
        const body = (
          <>
            <b className="font-mono text-2xl font-semibold text-foreground tabular-nums">{t.value}</b>
            <span className="text-xs">{t.label}</span>
          </>
        );
        return t.onClick ? (
          <button
            key={t.label}
            type="button"
            aria-pressed={t.pressed}
            onClick={t.onClick}
            className={cn(
              "grid cursor-pointer justify-items-start rounded-md border-2 px-3 py-1.5 text-left transition-colors duration-200",
              tone,
              t.pressed ? "border-foreground" : "border-transparent hover:border-foreground/30",
            )}
          >
            {body}
          </button>
        ) : (
          <div key={t.label} className={cn("grid rounded-md px-3 py-1.5", tone)}>{body}</div>
        );
      })}
    </div>
  );
}

// 라벨·값 목록. 값이 비면 그 줄을 뺀다.
export function Fields({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== "" && v !== null && v !== undefined && v !== false);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground max-sm:mt-1">{k}</dt>
          <dd className="break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// 왼쪽 날짜 칸이 있는 카드(청약·데이트). stub 이 없으면 본문만. 임박(hot)은 주황.
export function RowCard({ stub, dim, children }: { stub?: StubInfo; dim?: boolean; children: ReactNode }) {
  return (
    <Card size="sm" className={cn("grid gap-0 py-0", stub && "grid-cols-[78px_minmax(0,1fr)] sm:grid-cols-[100px_minmax(0,1fr)]", dim && "opacity-60")}>
      {stub && (
        <div
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 border-r px-1.5 py-3 text-center",
            stub.hot ? TONE_CLASS.orange : "bg-muted",
          )}
        >
          <b className="font-mono text-base font-semibold whitespace-nowrap sm:text-lg">{stub.big}</b>
          {stub.small && <span className={cn("text-xs", !stub.hot && "text-muted-foreground")}>{stub.small}</span>}
          {stub.sub && <small className={cn("text-xs", !stub.hot && "text-muted-foreground")}>{stub.sub}</small>}
        </div>
      )}
      <div className="grid min-w-0 content-start gap-1.5 px-4 py-3">{children}</div>
    </Card>
  );
}

// 카드 태그. 상태(내 표시)·무료는 그 색, 분류·지역 같은 나머지는 회색(toneOf)
export function Tags({ tags }: { tags: (string | false | null | undefined)[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {tags.filter((t): t is string => !!t).map((t, i) => (
        <Badge key={`${i}-${t}`} variant={toneOf(t)}>{t}</Badge>
      ))}
    </div>
  );
}

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("cursor-pointer font-medium text-primary hover:underline", className)}>
      {children} ↗
    </a>
  );
}

export function SelectBox({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 cursor-pointer rounded-md border bg-background px-2 text-sm"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-1.5 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 cursor-pointer" />
      {label}
    </label>
  );
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      placeholder={placeholder}
      aria-label="검색"
      onChange={(e) => onChange(e.target.value)}
      className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm sm:max-w-64"
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}
