"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { isHttps, markOf, naverMap } from "../lib/board";
import {
  LINE2_AREAS, LINE2_DEFAULT, LINE2_KINDS, LINE2_LEVELS, LINE2_SORTS, LINE2_STATUSES, LINE2_TABS, inLevel, line2DaysLeft,
  line2Ended, line2Hidden, line2New, line2Period, line2Seen, line2Tabs, line2View, seenUptoAfter, seenUptoOf, toLine2Row,
  type Line2Filter, type Line2Row,
} from "../lib/line2";
import type { SutoItem } from "../types";
import { OwnerTools, type OnSetting, type OwnerActions } from "./item-card";
import { Check, Chips, Empty, ExtLink, Fields, ItemId, RowCard, Search, SelectBox, Stats, Tags } from "./parts";

interface BoardProps {
  items: SutoItem[];
  settings: Record<string, unknown>;
  owner: boolean;
  today: string;
  actions: OwnerActions;
  onSetting: OnSetting;
}

// "안 본 것만"은 이 브라우저에서 다음에도 켜진 채로(line2-board.html:213-215)
const UNSEEN_KEY = "line2-un";
const loadUnseen = () => {
  try {
    return localStorage.getItem(UNSEEN_KEY) === "1";
  } catch {
    return false;
  }
};

// 2호선 나들이: 등급 상·중, 상 먼저, 패스 숨김이 기본(line2-board.html:100-105,122)
export function Line2Board({ items, settings, owner, today, actions, onSetting }: BoardProps) {
  const rows = useMemo(() => items.map(toLine2Row), [items]);
  // 보드는 응답이 온 뒤(브라우저에서만) 그려져 localStorage 를 첫 상태에 바로 쓴다
  const [f, setF] = useState<Line2Filter>(() => ({ ...LINE2_DEFAULT, unseen: owner && loadUnseen() }));
  const set = (patch: Partial<Line2Filter>) => setF((prev) => ({ ...prev, ...patch }));
  const upto = owner ? seenUptoOf(settings.seen_upto) : "";
  const setUnseen = (unseen: boolean) => {
    set({ unseen });
    try {
      localStorage.setItem(UNSEEN_KEY, unseen ? "1" : "");
    } catch {
      // 저장 못 해도 이번 화면에서는 켜진다
    }
  };

  // line2-board.html:165-172 칩 건수: 숨김 아닌 것(open) 중 고른 등급(live) 기준
  const tabs = line2Tabs(today);
  const open = rows.filter((r) => !line2Hidden(r, today));
  const live = open.filter((r) => inLevel(r, f.level));
  const view = line2View(rows, f, today, upto);
  const fresh = owner ? open.filter((r) => line2New(r, upto)) : [];

  const tiles = [
    { label: "오늘 저녁 가능", value: live.filter(tabs.tonight).length },
    { label: "7일 안 종료", value: live.filter((r) => (line2DaysLeft(r, today) ?? 99) <= 7).length },
    ...(owner ? [{ label: "가볼래", value: rows.filter((r) => markOf(r.item) === "가볼래" && !line2Ended(r, today)).length }] : []),
  ];

  return (
    <div className="space-y-4">
      <Stats tiles={tiles} />
      <div className="space-y-2">
        <Chips
          label="역"
          options={LINE2_AREAS.map(([a, park]) => ({ value: a, label: park ? `${a}(공원)` : a, count: live.filter((r) => r.area === a).length }))}
          isOn={(v) => f.area === v}
          onToggle={(v) => set({ area: f.area === v ? "" : v })}
        />
        <Chips label="등급" options={LINE2_LEVELS.map((l) => ({ value: l, count: open.filter((r) => inLevel(r, l)).length }))} isOn={(v) => f.level === v} onToggle={(v) => set({ level: v })} />
        <Chips
          label="언제"
          options={LINE2_TABS.map(([k, l]) => ({ value: k, label: l, count: live.filter(tabs[k]).length }))}
          isOn={(v) => f.tab === v}
          onToggle={(v) => set({ tab: LINE2_TABS.find(([k]) => k === v)?.[0] ?? "all" })}
        />
        <Chips
          label="종류"
          options={LINE2_KINDS.map((k) => ({ value: k, count: k === "전체" ? live.length : live.filter((r) => r.kind === k).length }))}
          isOn={(v) => f.kind === v}
          onToggle={(v) => set({ kind: v })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SelectBox label="정렬" value={f.sort} options={LINE2_SORTS} onChange={(sort) => set({ sort })} />
        {owner && (
          <SelectBox
            label="내 상태"
            value={f.status}
            options={["전체", "표시 안 함", ...LINE2_STATUSES].map((s) => [s, s])}
            onChange={(status) => set({ status })}
          />
        )}
        <Check label="무료만" checked={f.free} onChange={(free) => set({ free })} />
        {owner && <Check label="패스 숨김" checked={f.hidePass} onChange={(hidePass) => set({ hidePass })} />}
        {owner && <Check label="안 본 것만" checked={f.unseen} onChange={setUnseen} />}
        <Search value={f.q} onChange={(q) => set({ q })} placeholder="이름·장소·브랜드 검색" />
      </div>
      <p className="text-sm text-muted-foreground">
        {view.length}건{f.level === "전체" ? "" : ` · 등급 ${f.level}`}{f.area ? ` · ${f.area}` : ""}{f.unseen ? " · 안 본 것만" : ""}
      </p>
      {owner && <SeenBar rows={rows} fresh={fresh} level={f.level} upto={upto} onSetting={onSetting} />}
      {view.length === 0 ? (
        <Empty>
          {!rows.length
            ? "아직 항목이 없습니다. 다음 갱신(매일 12시쯤)을 기다려 주세요."
            : f.unseen && !fresh.length
              ? "안 본 것이 없습니다. 봤음 표시한 것까지 보려면 '안 본 것만'을 끄세요. 다음 갱신은 매일 12시쯤입니다."
              : "조건에 맞는 항목이 없습니다. 등급을 전체로 바꾸거나 역·탭을 풀어 보세요."}
        </Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.map((r) => <Line2Card key={r.item.id} row={r} owner={owner} upto={upto} today={today} actions={actions} />)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        등급: 상 = 이것 때문에 그 역에 갈 만함, 중 = 근처에 간 김에 또는 취향이 맞으면, 하 = 할인 안내·단순 매장 판매 등.
        운영 시간·가격은 수집처 기준이라 가기 전에 링크에서 다시 확인하세요. &apos;오늘 저녁&apos;은 평일 19시 이후에도 여는 곳(주말엔 그날 여는 곳)입니다.
      </p>
    </div>
  );
}

// line2-board.html:147-163
function Line2Card({ row: r, owner, upto, today, actions }: { row: Line2Row; owner: boolean; upto: string; today: string; actions: OwnerActions }) {
  const left = line2DaysLeft(r, today);
  const status = markOf(r.item);
  return (
    <RowCard dim={line2Hidden(r, today)}>
      <Tags
        tags={[
          `등급 ${r.lv}`, r.area || "?", r.kind, owner && line2New(r, upto) && "신규", owner && line2Seen(r, upto) && "봤음",
          left !== null && left >= 0 && left <= 7 && (left ? `D-${left}` : "오늘 끝"),
          r.wkEve && "평일 저녁", r.wkend && "주말", r.leave && "연차각", owner && status, r.site,
        ]}
      />
      <h3 className="text-base font-bold">{owner && <ItemId item={r.item} />}{r.title}</h3>
      {r.sum && <p className="text-sm">{r.sum}</p>}
      {r.pick && <p className="text-sm font-medium text-primary">{r.pick}</p>}
      <Fields
        rows={[
          ["기간", line2Period(r, today)],
          ["장소", r.place && <>{r.place} <ExtLink href={naverMap(r.place)}>지도</ExtLink></>],
          ["운영", r.hours],
          ["가격", r.price],
          ["예약", r.resv],
          ["연차각", r.leave],
        ]}
      />
      {isHttps(r.item.url) && <ExtLink href={r.item.url} className="text-sm">{r.site || "사이트"} 열기</ExtLink>}
      {owner && <OwnerTools board="line2" item={r.item} {...actions} />}
    </RowCard>
  );
}

// line2-board.html:174-176,192-211 여기까지 봤어요(line2/seen_upto) · 되돌리기(이 화면에서 마지막으로 누른 것만)
function SeenBar({ rows, fresh, level, upto, onSetting }: { rows: Line2Row[]; fresh: Line2Row[]; level: string; upto: string; onSetting: OnSetting }) {
  const [undo, setUndo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const low = fresh.filter((r) => !inLevel(r, level)).length;
  const save = async (to: string, back: string | null) => {
    setBusy(true);
    const err = await onSetting("seen_upto", to);
    setError(err);
    if (!err) setUndo(back);
    setBusy(false);
  };
  if (!fresh.length && undo === null && !error) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {fresh.length > 0 && (
        <Button size="sm" disabled={busy} onClick={() => save(seenUptoAfter(rows, upto), upto)} className="cursor-pointer">
          여기까지 봤어요 · 안 본 {fresh.length}건에 봤음 표시{low ? ` (지금 등급에서 안 보이는 ${low}건 포함)` : ""}
        </Button>
      )}
      {undo !== null && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => save(undo, null)} className="cursor-pointer">되돌리기</Button>
      )}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
