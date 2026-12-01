"use client";

import { useState } from "react";
import {
  TAX_CALENDAR,
  CATEGORY_LABELS,
  CATEGORY_COLORS,
  type TaxEvent,
} from "@/domains/calculators/lib/data/tax/tax-calendar";
import Link from "next/link";

const MONTHS = [
  "1월", "2월", "3월", "4월", "5월", "6월",
  "7월", "8월", "9월", "10월", "11월", "12월",
];

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as TaxEvent["category"][];

function CategoryBadge({ category }: { category: TaxEvent["category"] }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${CATEGORY_COLORS[category]}`}
    >
      {CATEGORY_LABELS[category]}
    </span>
  );
}

function EventCard({ event, isCurrent }: { event: TaxEvent; isCurrent: boolean }) {
  const dateText = event.endDay
    ? `${event.month}/${event.day} ~ ${event.month}/${event.endDay}`
    : `${event.month}/${event.day}`;

  return (
    <div
      className={`rounded-lg border p-4 transition-colors ${
        isCurrent
          ? "border-blue-300 bg-blue-50/50 dark:bg-blue-950/50 ring-1 ring-blue-200"
          : "border-border bg-card"
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h3 className="font-semibold text-sm leading-tight">{event.title}</h3>
        <CategoryBadge category={event.category} />
      </div>
      <p className="text-xs text-muted-foreground mb-2">{event.description}</p>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          <span className="font-medium">기간:</span> {dateText}
        </span>
        <span className="text-muted-foreground">
          <span className="font-medium">대상:</span> {event.target}
        </span>
      </div>
    </div>
  );
}

export default function TaxCalendarPage() {
  const currentMonth = new Date().getMonth() + 1;
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<Set<TaxEvent["category"]>>(
    new Set(ALL_CATEGORIES)
  );

  const toggleCategory = (cat: TaxEvent["category"]) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const filteredEvents = TAX_CALENDAR.filter((e) => {
    if (selectedMonth !== null && e.month !== selectedMonth) return false;
    if (!selectedCategories.has(e.category)) return false;
    return true;
  });

  const eventsGroupedByMonth = MONTHS.map((label, i) => ({
    month: i + 1,
    label,
    events: filteredEvents.filter((e) => e.month === i + 1),
  })).filter((g) => g.events.length > 0);

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">세금 신고 캘린더 2026</h1>
      <p className="text-muted-foreground mb-6">
        놓치면 가산세! 프리랜서·사업자·직장인을 위한 연간 세금 일정을 한눈에 확인하세요.
      </p>

      {/* Current month highlight */}
      {TAX_CALENDAR.filter((e) => e.month === currentMonth).length > 0 && (
        <div className="mb-6 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50 p-4">
          <h2 className="text-sm font-semibold text-blue-800 dark:text-blue-200 mb-1">
            이번 달 ({MONTHS[currentMonth - 1]}) 일정
          </h2>
          <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
            {TAX_CALENDAR.filter((e) => e.month === currentMonth).map((e, i) => (
              <li key={i}>• {e.title}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        {/* Month filter */}
        <div className="flex-1">
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            월 선택
          </label>
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setSelectedMonth(null)}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                selectedMonth === null
                  ? "bg-foreground text-background border-foreground"
                  : "border-border hover:bg-accent"
              }`}
            >
              전체
            </button>
            {MONTHS.map((m, i) => (
              <button
                key={i}
                onClick={() => setSelectedMonth(i + 1)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  selectedMonth === i + 1
                    ? "bg-foreground text-background border-foreground"
                    : i + 1 === currentMonth
                      ? "border-blue-300 bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 dark:hover:bg-blue-900"
                      : "border-border hover:bg-accent"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Category filter */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            세금 유형
          </label>
          <div className="flex flex-wrap gap-1">
            {ALL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => toggleCategory(cat)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  selectedCategories.has(cat)
                    ? CATEGORY_COLORS[cat]
                    : "border-border text-muted-foreground opacity-50"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Timeline */}
      {eventsGroupedByMonth.length === 0 ? (
        <p className="text-center text-muted-foreground py-12">
          해당 조건에 맞는 일정이 없습니다.
        </p>
      ) : (
        <div className="space-y-6">
          {eventsGroupedByMonth.map((group) => (
            <div key={group.month}>
              <h2
                className={`text-lg font-bold mb-3 flex items-center gap-2 ${
                  group.month === currentMonth ? "text-blue-700 dark:text-blue-300" : ""
                }`}
              >
                {group.label}
                {group.month === currentMonth && (
                  <span className="text-xs font-normal bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full">
                    이번 달
                  </span>
                )}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.events.map((event, i) => (
                  <EventCard
                    key={i}
                    event={event}
                    isCurrent={event.month === currentMonth}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CTA */}
      <div className="mt-10 rounded-lg border bg-muted/30 p-6 text-center">
        <p className="text-sm font-medium mb-2">
          5월 종합소득세, 미리 계산해보세요
        </p>
        <Link
          href="/calculators"
          className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          프리랜서 세금 계산기로 이동
        </Link>
      </div>

    </div>
  );
}
