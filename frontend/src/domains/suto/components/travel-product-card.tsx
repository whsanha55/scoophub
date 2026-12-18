"use client";

import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatDay, formatValue, formatWon, priceOf, type TravelProduct } from "../lib/board";
import type { SutoMarkInput } from "../types";
import { MarkEditor } from "./mark-editor";

interface TravelProductCardProps {
  product: TravelProduct;
  owner: boolean;
  onMark: (id: number, input: SutoMarkInput) => Promise<string | null>;
}

// 여행 상품 하나와 백엔드가 고른 출발(상품당 5번째로 싼 가격 이하, 동점 포함). 오너만 출발별 표시를 펼쳐 본다.
export function TravelProductCard({ product, owner, onMark }: TravelProductCardProps) {
  // suto-event boards/travel.json: dest 는 area, kind 는 category 컬럼, 나머지는 data
  const { data } = product;
  const first = product.deps[0];
  const place = [formatValue(data.nation), first.area].filter(Boolean).join(" · ");
  const meta = [formatValue(data.src), formatValue(data.agency), first.category].filter(Boolean);

  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            {place && <p className="text-sm font-semibold">{place}</p>}
            {product.url ? (
              <a href={product.url} target="_blank" rel="noopener noreferrer" className="cursor-pointer hover:underline">
                {product.title} <ExternalLink className="inline h-3 w-3" />
              </a>
            ) : (
              <p>{product.title}</p>
            )}
            <p className="text-xs text-muted-foreground">{meta.join(" · ")}</p>
          </div>
          <p className="shrink-0 text-lg font-semibold">{formatWon(product.min)}~</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {product.deps.map((dep) => (
            <a
              key={dep.id}
              href={dep.url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "rounded-md border px-2 py-1 text-sm",
                priceOf(dep) === product.min && "border-primary font-semibold",
              )}
            >
              {formatDay(dep.start_date)} {formatWon(priceOf(dep))}
              {dep.data.leave !== undefined && <span className="text-muted-foreground"> · 연차{formatValue(dep.data.leave)}</span>}
              {owner && dep.mark?.status && <Badge className="ml-1">{dep.mark.status}</Badge>}
            </a>
          ))}
        </div>
        {owner && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">출발별 표시와 메모</summary>
            <ul className="mt-2 space-y-3">
              {product.deps.map((dep) => (
                <li key={dep.id} className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {formatDay(dep.start_date)} · {formatWon(priceOf(dep))}
                  </p>
                  <MarkEditor board="travel" item={dep} onChange={onMark} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
