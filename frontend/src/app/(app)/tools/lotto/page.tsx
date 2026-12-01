"use client";

import { useState, useCallback } from "react";
import { generateLotto } from "@/domains/calculators/lib/tools/lotto";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

const BALL_COLORS = [
  "bg-amber-500",
  "bg-orange-500",
  "bg-red-500",
  "bg-pink-500",
  "bg-violet-500",
  "bg-blue-500",
];

export default function LottoPage() {
  const [numbers, setNumbers] = useState<number[]>([]);

  const draw = useCallback(() => setNumbers(generateLotto()), []);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">로또 번호 생성기</h1>
        <p className="text-muted-foreground">
          1~45 중 무작위 6개 번호를 추첨합니다. 안전한 난수(crypto)를 사용합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2">
          <button
            type="button"
            onClick={draw}
            className="w-full px-4 py-2.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors cursor-pointer"
          >
            번호 추첨
          </button>
        </div>

        <div className="w-full md:w-1/2 space-y-4">
          {numbers.length > 0 ? (
            <Card>
              <CardContent className="py-8">
                <div className="flex flex-wrap justify-center gap-3">
                  {numbers.map((n, i) => (
                    <div
                      key={i}
                      className={`${BALL_COLORS[i % BALL_COLORS.length]} h-14 w-14 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0`}
                    >
                      {n}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">
                번호 추첨을 누르면 6개 번호가 표시됩니다
              </p>
            </div>
          )}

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
