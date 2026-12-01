"use client";

import { useState } from "react";
import {
  daysUntil,
  formatDDay,
  dateFromOffset,
  formatDateKorean,
  parseLocalDate,
  toDateString,
} from "@/domains/calculators/lib/tools/d-day";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

const inputClass =
  "w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export default function DDayPage() {
  const [target, setTarget] = useState(toDateString());
  const [base, setBase] = useState(toDateString());
  const [offset, setOffset] = useState(100);

  const targetDays = target ? daysUntil(parseLocalDate(target)) : null;
  const offsetDate = base ? dateFromOffset(parseLocalDate(base), offset) : null;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">디데이 계산기</h1>
        <p className="text-muted-foreground">
          오늘 기준 남은 디데이를 계산하고, 특정 날짜에서 일수를 더하거나 뺀 날짜를 구합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* 디데이 카운트 */}
        <div className="w-full md:w-1/2 space-y-4">
          <div>
            <label
              htmlFor="target"
              className="block text-sm font-medium mb-1.5"
            >
              디데이 날짜
            </label>
            <input
              id="target"
              type="date"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className={inputClass}
            />
          </div>

          {targetDays !== null && (
            <Card className="border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/50">
              <CardContent className="py-6">
                <p className="text-sm text-muted-foreground mb-1">디데이</p>
                <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">
                  {formatDDay(targetDays)}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {targetDays === 0
                    ? "오늘이 디데이입니다."
                    : targetDays > 0
                      ? `${targetDays}일 남았습니다.`
                      : `${Math.abs(targetDays)}일 지났습니다.`}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* 날짜 ± N일 */}
        <div className="w-full md:w-1/2 space-y-4">
          <div>
            <label
              htmlFor="base"
              className="block text-sm font-medium mb-1.5"
            >
              기준 날짜
            </label>
            <input
              id="base"
              type="date"
              value={base}
              onChange={(e) => setBase(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="offset"
              className="block text-sm font-medium mb-1.5"
            >
              더할 일수 (+/−)
            </label>
            <input
              id="offset"
              type="number"
              value={offset}
              onChange={(e) => setOffset(Number(e.target.value))}
              className={inputClass}
            />
          </div>

          {offsetDate && (
            <Card>
              <CardContent className="py-6">
                <p className="text-sm text-muted-foreground mb-1">결과 날짜</p>
                <p className="text-xl font-bold">
                  {formatDateKorean(offsetDate)}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  {offset >= 0 ? `${offset}일 후` : `${Math.abs(offset)}일 전`}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Link
        href="/tools"
        className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-6"
      >
        다른 생활 도구 →
      </Link>
    </div>
  );
}
