import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "대출 계산기",
  description: "DSR 한도, 중도상환수수료, 대환대출 비교, 원리금/원금균등 상환방식 비교.",
};
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const LOAN_CALCULATORS = [
  {
    label: "DSR 계산기",
    description: "총상환원리금 비율로 대출 한도 확인",
    href: "/loan/dsr",
  },
  {
    label: "중도상환수수료",
    description: "조기 상환 시 수수료와 면제 비율 계산",
    href: "/loan/prepayment-fee",
  },
  {
    label: "대환대출 시뮬레이터",
    description: "기존 vs 신규 대출 총비용 비교",
    href: "/loan/refinance",
  },
  {
    label: "상환방식 비교",
    description: "원리금균등 vs 원금균등 vs 만기일시",
    href: "/loan/repayment-methods",
  },
];

export default function LoanPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-tone-purple">
          <Banknote className="h-5 w-5 text-tone-purple-fg" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">대출 계산기</h1>
          <p className="text-sm text-muted-foreground">DSR, 중도상환수수료, 대환비교, 상환방식</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {LOAN_CALCULATORS.map((calc) => (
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
