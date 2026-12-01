"use client";

import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

const tips = [
  {
    icon: "📊",
    title: '경비율 활용 — "내 업종 경비율, 제대로 알고 계신가요?"',
    body: "단순경비율이 적용되는 소규모 사업자(프리랜서)는 실제 경비 증빙 없이도 수입의 60~80%를 경비로 인정받을 수 있습니다. 업종에 따라 경비율 차이가 크므로 정확한 업종코드를 확인하세요.",
    points: [
      "업종코드 940909(개발자) = 64.1%",
      "업종코드 940906(배달) = 79.4%",
    ],
    cta: { label: "내 업종 경비율 확인하기 →", href: "/tax/expense-rate" },
  },
  {
    icon: "💰",
    title: '놓치기 쉬운 소득공제 — "이것만 챙겨도 수십만원 절세"',
    body: "프리랜서도 직장인처럼 소득공제를 받을 수 있습니다. 국민연금, 건강보험료는 전액 소득공제, 부양가족 1명당 150만원 공제.",
    points: [
      "인적공제: 본인 150만, 배우자 150만, 자녀 1인당 150만",
      "국민연금: 납부액 전액 공제 (지역가입자 소득의 9.5%)",
      "건강보험: 납부액 전액 공제",
      "주택자금공제: 월세 세액공제 (총급여 8천만 이하 시)",
    ],
    cta: { label: "공제 반영해서 계산해보기 →", href: "/calculators" },
  },
  {
    icon: "🧾",
    title: '세액공제 꼭 챙기기 — "표준세액공제 7만원 + 전자신고 2만원"',
    body: "특별한 조건 없이 누구나 받을 수 있는 공제입니다. 홈택스 전자신고만 해도 2만원 추가 공제. 합계 9만원.",
    points: ["표준세액공제 70,000 + 전자신고 20,000 = 90,000원"],
    cta: { label: "세액공제 반영 계산하기 →", href: "/tax/income-tax" },
  },
  {
    icon: "📅",
    title: '신고 기한 지키기 — "하루 늦으면 가산세 최대 20%"',
    body: "종합소득세 신고 기한은 매년 5월 31일.",
    points: [
      "1개월 이내 기한 후 신고: 무신고 가산세 50% 감면",
      "3개월 이내: 20% 감면",
      "미신고 시: 무신고 가산세 20% + 납부지연가산세(연 8.03%)",
    ],
    cta: { label: "세금 신고 일정 확인하기 →", href: "/tax/tax-calendar" },
  },
  {
    icon: "🏢",
    title: '사업자등록 고려 — "매출 4,800만원 넘으면 검토하세요"',
    body: "간이과세자로 사업자등록하면 부가세 부담이 줄고, 경비 증빙으로 실제 지출을 공제받을 수 있어 절세 효과가 큽니다. 단, 매출 규모와 경비 비중에 따라 유불리가 다르므로 비교 계산 필수.",
    points: ["간이과세 기준 연 매출 1억 400만원 미만"],
    cta: { label: "사업자 vs 프리랜서 비교하기 →", href: "/tax/business-vs-freelancer" },
  },
  {
    icon: "🔍",
    title: '환급 대행 수수료 절약 — "환급액의 10~20%를 수수료로?"',
    body: "세금 환급 대행 서비스는 환급액의 10~20%를 수수료로 가져갑니다. 환급액이 65만원이라면 수수료 약 10만원. 직접 계산하고 홈택스에서 신고하면 수수료 0원.",
    points: ["환급 대행 수수료 typical 15%"],
    cta: { label: "내 환급액 무료로 확인하기 →", href: "/tax/withholding-refund" },
  },
];

export default function TaxTipsPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">
          프리랜서 절세 팁 6가지
        </h1>
        <p className="text-muted-foreground">
          프리랜서·N잡러가 꼭 알아야 할 절세 방법을 정리했습니다
        </p>
      </div>

      <div className="space-y-4">
        {tips.map((tip, i) => (
          <Card key={i}>
            <CardContent className="py-5">
              <h2 className="text-lg font-semibold mb-2">
                <span className="mr-2">{tip.icon}</span>
                {tip.title}
              </h2>
              <p className="text-sm text-muted-foreground mb-3 leading-relaxed">
                {tip.body}
              </p>
              <ul className="text-sm space-y-1 mb-3">
                {tip.points.map((point, j) => (
                  <li key={j} className="flex items-start gap-2">
                    <span className="text-muted-foreground mt-0.5">•</span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={tip.cta.href}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                {tip.cta.label}
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

    </div>
  );
}
