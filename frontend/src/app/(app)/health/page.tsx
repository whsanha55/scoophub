import type { Metadata } from "next";
import Link from "next/link";
import { Heart, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "건강 계산기",
  description: "BMI, TDEE(일일 칼로리), 체지방률 계산기.",
};
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const HEALTH_CALCULATORS = [
  {
    label: "BMI 계산기",
    description: "키와 몸무게로 체질량지수와 정상 범위 확인",
    href: "/health/bmi",
  },
  {
    label: "TDEE 계산기",
    description: "기초대사량과 활동량 기준 일일 칼로리 필요량",
    href: "/health/tdee",
  },
  {
    label: "체지방률 계산기",
    description: "신체 치수로 체지방률 추정",
    href: "/health/body-fat",
  },
];

export default function HealthPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-tone-pink">
          <Heart className="h-5 w-5 text-tone-pink-fg" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">건강 계산기</h1>
          <p className="text-sm text-muted-foreground">BMI, TDEE, 체지방률</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {HEALTH_CALCULATORS.map((calc) => (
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
