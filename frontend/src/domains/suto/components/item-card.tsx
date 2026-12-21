"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPeriod, isHttps } from "../lib/board";
import type { SutoItem, SutoMarkInput } from "../types";
import { MarkEditor } from "./mark-editor";
import { ExtLink, ItemId, RowCard, Tags } from "./parts";

export interface OwnerActions {
  onMark: (id: number, input: SutoMarkInput) => Promise<string | null>;
  onRemove: (id: number) => Promise<string | null>;
}

// 오너 설정 저장(값 통째로). 실패하면 에러 메시지
export type OnSetting = (key: string, value: unknown) => Promise<string | null>;

// 오너 전용: 상태·메모와 삭제(두 번 눌러야 지움). 보드 카드 아래에 붙인다.
export function OwnerTools({ board, item, onMark, onRemove }: OwnerActions & { board: string; item: SutoItem }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-1.5 border-t pt-2">
      <MarkEditor board={board} item={item} onChange={onMark} />
      <div className="flex items-center gap-2">
        {item.is_manual && <span className="text-xs text-muted-foreground">직접 추가</span>}
        <Button
          size="xs"
          variant={confirming ? "destructive" : "ghost"}
          onClick={async () => {
            if (!confirming) return setConfirming(true);
            setError(await onRemove(item.id));
            setConfirming(false);
          }}
          onBlur={() => setConfirming(false)}
          className="cursor-pointer"
        >
          {confirming ? "한 번 더 누르면 삭제" : "삭제"}
        </Button>
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>
    </div>
  );
}

// 보드 규칙에 맞지 않는 항목(웹에서 직접 넣은 가격 없는 여행 항목 등)의 단순 카드
export function PlainCard({ board, item, owner, actions }: { board: string; item: SutoItem; owner: boolean; actions: OwnerActions }) {
  return (
    <RowCard>
      <h3 className="font-semibold">
        {owner && <ItemId item={item} />}
        {isHttps(item.url) ? <ExtLink href={item.url}>{item.title || item.ext_key}</ExtLink> : item.title || item.ext_key}
      </h3>
      <Tags tags={[formatPeriod(item.start_date, item.end_date), item.category, item.area]} />
      {owner && <OwnerTools board={board} item={item} {...actions} />}
    </RowCard>
  );
}
