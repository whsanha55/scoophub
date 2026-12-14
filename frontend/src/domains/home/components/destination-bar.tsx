"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDestinationLine } from "../lib/format";
import type { Destination } from "../types";

interface DestinationBarProps {
  destinations: Destination[];
  onAdd: () => void;
  // 칩을 누르면 수정 창을 연다
  onEdit: (destination: Destination) => void;
}

// 목적지 한 줄: 목적지마다 요약 칩(누르면 수정)과 [+ 목적지].
export function DestinationBar({ destinations, onAdd, onEdit }: DestinationBarProps) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">목적지</h2>
      <ul className="flex flex-wrap gap-2">
        {destinations.map((destination) => (
          <li key={destination.id} className="min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => onEdit(destination)}
              aria-label={`${destination.name} 수정`}
              title="눌러서 수정"
              className={cn(
                "cursor-pointer rounded-lg border border-border px-2.5 py-1 text-left text-sm transition-colors [overflow-wrap:anywhere] hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                !destination.enabled && "text-muted-foreground line-through decoration-muted-foreground/40",
              )}
            >
              {formatDestinationLine(destination)}
              {!destination.enabled && " · 꺼짐"}
            </button>
          </li>
        ))}
        <li>
          <Button variant="outline" size="sm" onClick={onAdd} className="cursor-pointer">
            <Plus /> 목적지
          </Button>
        </li>
      </ul>
    </section>
  );
}
