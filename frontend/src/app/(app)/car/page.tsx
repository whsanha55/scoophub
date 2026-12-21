import type { Metadata } from "next";
import Link from "next/link";
import { Car, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "자동차 계산기",
  description: "자동차세, 연간 유지비, 할부/리스 비교, 전기차 vs 내연차 종합 비교.",
};
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const CAR_CALCULATORS = [
  {
    label: "자동차세 계산기",
    description: "연식·배기량·승차정원 기준 자동차세 연납/분납",
    href: "/car/car-tax",
  },
  {
    label: "자동차 유지비",
    description: "보험료·유류비·세금·수리비 연간 유지비 총정리",
    href: "/car/maintenance",
  },
  {
    label: "할부 vs 리스 비교",
    description: "할부·리스·렌트 총비용 비교",
    href: "/car/loan-vs-lease",
  },
  {
    label: "전기차 vs 내연차 비교",
    description: "구매비·유지비·세금 혜택 종합 비교",
    href: "/car/ev-compare",
  },
  {
    label: "카푸어 자가진단",
    description: "자동차 관련 지출 비율로 재정 건전성 확인",
    href: "/car/car-poor",
  },
];

export default function CarPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-tone-blue">
          <Car className="h-5 w-5 text-tone-blue-fg" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">자동차 계산기</h1>
          <p className="text-sm text-muted-foreground">자동차세, 유지비, 할부/리스, 전기차 비교</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {CAR_CALCULATORS.map((calc) => (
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
