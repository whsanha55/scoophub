"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatPeriod, formatValue } from "../lib/board";
import type { SutoItem, SutoMarkInput } from "../types";
import { MarkEditor } from "./mark-editor";

interface ItemCardProps {
  board: string;
  item: SutoItem;
  owner: boolean;
  onMark: (id: number, input: SutoMarkInput) => Promise<string | null>;
  onRemove: (id: number) => Promise<string | null>;
}

// 보드마다 data 키가 달라 공통 컬럼만 카드에 보이고 나머지는 펼쳐 보게 한다.
export function ItemCard({ board, item, owner, onMark, onRemove }: ItemCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const period = formatPeriod(item.start_date, item.end_date);
  const fields = Object.entries(item.data).filter(([, v]) => v !== null && v !== "");

  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          {item.url ? (
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="cursor-pointer font-medium hover:underline">
              {item.title || item.ext_key} <ExternalLink className="inline h-3 w-3" />
            </a>
          ) : (
            <p className="font-medium">{item.title || item.ext_key}</p>
          )}
          {owner && item.mark?.status && <Badge>{item.mark.status}</Badge>}
        </div>
        <div className="flex flex-wrap gap-1.5 text-sm text-muted-foreground">
          {period && <span>{period}</span>}
          {item.category && <Badge variant="outline">{item.category}</Badge>}
          {item.area && <Badge variant="outline">{item.area}</Badge>}
          {owner && item.is_manual && <Badge variant="secondary">직접 추가</Badge>}
        </div>
        {fields.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">자세히 ({fields.length})</summary>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {fields.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-all">{formatValue(v)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        {owner && (
          <div className="space-y-1.5 border-t pt-2">
            <MarkEditor board={board} item={item} onChange={onMark} />
            <div className="flex items-center gap-2">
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
        )}
      </CardContent>
    </Card>
  );
}
