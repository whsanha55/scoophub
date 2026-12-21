"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TONE_CLASS } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { statusesOf, toneOf } from "../lib/board";
import type { SutoItem, SutoMarkInput } from "../types";

interface MarkEditorProps {
  board: string;
  item: SutoItem;
  onChange: (id: number, input: SutoMarkInput) => Promise<string | null>;
}

// 오너 전용 상태·메모. 고른 상태는 그 태그 색으로 보인다. 같은 상태를 다시 누르면 해제한다. 메모는 입력칸을 벗어날 때 저장한다.
// 메모 입력 중 상태 버튼을 누르면 blur(메모 저장)와 click(상태 저장)이 연달아 나가므로, 저장은 한 번에 하나씩 순서대로 보낸다
// (먼저 보낸 메모 저장의 옛 상태가 나중에 커밋돼 방금 고른 상태를 지우지 않게).
export function MarkEditor({ board, item, onChange }: MarkEditorProps) {
  const statuses = statusesOf(board);
  const current = item.mark?.status ?? null;
  const [memo, setMemo] = useState(item.mark?.memo ?? "");
  const [error, setError] = useState<string | null>(null);

  const queue = useRef<Promise<void>>(Promise.resolve());
  const save = (input: SutoMarkInput) => {
    queue.current = queue.current.then(async () => setError(await onChange(item.id, input)));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {statuses.map((s) => (
          <Button
            key={s}
            size="xs"
            // 고른 것은 variant 없이(null: outline 의 바탕·hover 색을 빼고) 태그 색 바탕만
            variant={current === s ? null : "outline"}
            aria-pressed={current === s}
            onClick={() => save({ status: current === s ? null : s })}
            className={cn("cursor-pointer", current === s && [TONE_CLASS[toneOf(s)], "hover:opacity-80"])}
          >
            {s}
          </Button>
        ))}
        {item.mark?.req_state && (
          <span className="text-xs text-muted-foreground">
            요청 {item.mark.req_state}
            {item.mark.req_result ? ` · ${item.mark.req_result}` : ""}
          </span>
        )}
      </div>
      <Input
        value={memo}
        placeholder="메모"
        aria-label="메모"
        onChange={(e) => setMemo(e.target.value)}
        onBlur={() => memo !== (item.mark?.memo ?? "") && save({ status: current, memo })}
        className="h-8 text-sm"
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
