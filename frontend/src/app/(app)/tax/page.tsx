import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "세금 계산기",
  description:
    "프리랜서·N잡러·직장인을 위한 무료 세금 계산기 — 종합소득세, 부가세, 3.3% 환급, 퇴직금, 4대보험.",
};
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const TAX_CALCULATORS = [
  {
    label: "연봉 실수령액",
    description: "연봉 → 월·연 실수령액 (4대보험·소득세)",
    href: "/tax/salary-net",
  },
  {
    label: "프리랜서 세금",
    description: "3.3% 사업소득세, 종합소득세 미리 계산",
    href: "/tax/freelancer",
  },
  {
    label: "종합소득세",
    description: "사업소득 + 근로소득 복합 계산",
    href: "/tax/income-tax",
  },
  {
    label: "3.3% 환급",
    description: "원천징수 세액 환급액 계산",
    href: "/tax/withholding-refund",
  },
  {
    label: "성과급 실수령",
    description: "성과급 세후 수령액 계산",
    href: "/tax/bonus",
  },
  {
    label: "부가세",
    description: "매출부가세, 매입부가세, 납부세액",
    href: "/tax/vat",
  },
  {
    label: "퇴직금",
    description: "퇴직금 및 퇴직소득세 계산",
    href: "/tax/severance-pay",
  },
  {
    label: "해외주식 양도세",
    description: "미국주식 등 해외주식 양도소득세",
    href: "/tax/foreign-stock-tax",
  },
  {
    label: "상속세·증여세",
    description: "상속세 및 증여세 시뮬레이션",
    href: "/tax/inheritance-gift-tax",
  },
  {
    label: "4대보험",
    description: "국민연금, 건강보험, 고용보험, 산재보험",
    href: "/tax/insurance",
  },
  {
    label: "국민연금 수령액",
    description: "예상 연금 수령액 계산",
    href: "/tax/national-pension",
  },
  {
    label: "실업급여",
    description: "실업급여 조건 및 수령액 계산",
    href: "/tax/unemployment-benefits",
  },
  {
    label: "세금 시뮬레이션",
    description: "연간 종합 세금 시뮬레이션",
    href: "/tax/simulation",
  },
  {
    label: "적금 이자",
    description: "적금 이자 및 이자소득세 계산",
    href: "/tax/savings-interest",
  },
  {
    label: "복합소득 (N잡러)",
    description: "사업 + 근로 복합 소득세",
    href: "/tax/combined-income",
  },
];

export default function TaxIndexPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <Calculator className="h-6 w-6 text-tone-blue-fg" />
          <h1 className="text-2xl md:text-3xl font-bold">세금 계산기</h1>
        </div>
        <p className="text-muted-foreground">
          프리랜서·N잡러·직장인을 위한 무료 세금 계산기
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TAX_CALCULATORS.map((calc) => (
          <Link key={calc.href} href={calc.href}>
            <Card className="h-full hover:shadow-sm transition-shadow cursor-pointer group">
              <CardHeader className="py-4 px-5">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">
                    {calc.label}
                  </CardTitle>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </CardHeader>
              <CardContent className="pt-0 px-5 pb-4">
                <CardDescription className="text-xs">
                  {calc.description}
                </CardDescription>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
