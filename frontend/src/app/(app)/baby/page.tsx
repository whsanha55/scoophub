import type { Metadata } from "next";
import Link from "next/link";
import { Baby, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "육아 계산기",
  description: "출산 지원금, 육아휴직 급여, 부모급여 계산기.",
};
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const BABY_CALCULATORS = [
  {
    label: "출산 지원금 총정리",
    description: "2026년 정부·지자체 출산 지원금 종합 가이드",
    href: "/baby/birth-benefits",
  },
  {
    label: "육아휴직 급여 계산기",
    description: "육아휴직 기간 동안 받는 급여와 통상임금 계산",
    href: "/baby/parental-leave",
  },
  {
    label: "부모급여 계산기",
    description: "부모급여 및 아동수당 지급액 확인",
    href: "/baby/parental-allowance",
  },
];

export default function BabyPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-tone-pink">
          <Baby className="h-5 w-5 text-tone-pink-fg" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">육아 계산기</h1>
          <p className="text-sm text-muted-foreground">출산지원금, 육아휴직, 부모급여</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {BABY_CALCULATORS.map((calc) => (
          <Link key={calc.href} href={calc.href}>
            <Card className="h-full hover:shadow-md transition-shadow cursor-pointer group">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{calc.label}</CardTitle>
                  <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm">{calc.description}</CardDescription>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
