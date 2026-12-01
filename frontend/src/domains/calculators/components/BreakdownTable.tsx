"use client";

import { useState } from "react";

interface BreakdownRow {
  label: string;
  value: number;
  highlight?: boolean;
  indent?: boolean;
}

interface BreakdownTableProps {
  title?: string;
  rows: BreakdownRow[];
  defaultOpen?: boolean;
}

function formatKRW(value: number): string {
  return Math.round(value).toLocaleString("ko-KR") + "원";
}

export default function BreakdownTable({
  title = "상세 계산 과정",
  rows,
  defaultOpen = false,
}: BreakdownTableProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border rounded-lg">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors"
      >
        {title}
        <svg
          className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>
      {open && (
        <div className="border-t px-4 py-3 space-y-2">
          {rows.map((row, i) => (
            <div
              key={i}
              className={`flex items-center justify-between text-sm ${
                row.highlight ? "font-bold text-foreground" : "text-muted-foreground"
              } ${row.indent ? "pl-4" : ""}`}
            >
              <span>{row.label}</span>
              <span className={row.highlight ? "text-base" : ""}>
                {formatKRW(row.value)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
