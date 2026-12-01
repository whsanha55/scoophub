"use client";

import { useState, useMemo } from "react";
import { countChars } from "@/domains/calculators/lib/tools/char-count";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

export default function CharCountPage() {
  const [text, setText] = useState("");

  const result = useMemo(() => countChars(text), [text]);

  const stats = [
    { label: "공백 포함", value: result.length },
    { label: "공백 제외", value: result.lengthNoSpace },
    { label: "글자수 (grapheme)", value: result.grapheme },
    { label: "단어수", value: result.words },
    { label: "줄수", value: result.lines },
    { label: "바이트 (UTF-8)", value: result.bytes },
  ];

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">글자수 세기</h1>
        <p className="text-muted-foreground">
          텍스트의 글자수·단어수·줄수·바이트수를 한글 조합과 이모지까지 정확히 계산합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="여기에 텍스트를 입력하세요"
            className="w-full h-64 p-4 rounded-lg border bg-background text-sm resize-y focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label="글자수를 셀 텍스트"
          />
        </div>

        <div className="w-full md:w-1/2 space-y-4">
          <Card>
            <CardContent className="py-4">
              <div className="space-y-3 text-sm">
                {stats.map((s) => (
                  <div key={s.label} className="flex justify-between">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="font-medium tabular-nums">
                      {s.value.toLocaleString("ko-KR")}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            ※ 글자수(grapheme)는 한글 조합형·이모지를 1글자로 셉니다. 공백 포함/제외는
            코드포인트 기준입니다.
          </p>

          <Link
            href="/tools"
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline block"
          >
            다른 생활 도구 →
          </Link>
        </div>
      </div>
    </div>
  );
}
