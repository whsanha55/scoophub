import type { Metadata } from "next";
import Link from "next/link";
import {
  Calculator,
  HomeIcon,
  Baby,
  Car,
  Heart,
  Banknote,
  ArrowRight,
  Wrench,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "계산기",
  description:
    "세금, 전월세, 육아, 자동차, 건강, 대출 계산기와 디데이·글자수·비밀번호·로또·룰렛 생활 도구.",
};

const CATEGORIES = [
  {
    label: "세금 계산기",
    description: "종합소득세, 부가세, 3.3% 환급, 퇴직금 등",
    href: "/tax",
    icon: Calculator,
    color: "text-tone-blue-fg",
    bg: "bg-tone-blue",
  },
  {
    label: "전월세 비교",
    description: "전세 vs 월세, 대출 한도, 전환율 등",
    href: "/rent",
    icon: HomeIcon,
    color: "text-tone-green-fg",
    bg: "bg-tone-green",
  },
  {
    label: "육아비용",
    description: "출산지원금, 육아휴직 급여 계산",
    href: "/baby",
    icon: Baby,
    color: "text-tone-pink-fg",
    bg: "bg-tone-pink",
  },
  {
    label: "자동차 비용",
    description: "취등록세, 자동차세, 유지비, 할부/리스",
    href: "/car",
    icon: Car,
    color: "text-tone-orange-fg",
    bg: "bg-tone-orange",
  },
  {
    label: "건강 계산기",
    description: "BMI, TDEE, 체지방률 계산",
    href: "/health",
    icon: Heart,
    color: "text-tone-pink-fg",
    bg: "bg-tone-pink",
  },
  {
    label: "대출 상환",
    description: "원리금균등, DSR, 중도상환, 대환",
    href: "/loan",
    icon: Banknote,
    color: "text-tone-purple-fg",
    bg: "bg-tone-purple",
  },
  {
    label: "생활 도구",
    description: "디데이, 글자수 세기, 비밀번호, 로또, 룰렛 등",
    href: "/tools",
    icon: Wrench,
    color: "text-tone-orange-fg",
    bg: "bg-tone-orange",
  },
];

export default function CalculatorsPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
      <div className="mb-8 md:mb-12">
        <h1 className="text-2xl md:text-4xl font-bold mb-3">
          생활에 필요한 모든 계산기와 도구
        </h1>
        <p className="text-muted-foreground text-base md:text-lg">
          세금, 주거, 육아, 자동차, 건강, 대출, 도구 — 무료로 바로 계산하고 활용하세요.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <Link key={cat.href} href={cat.href}>
              <Card className="h-full hover:shadow-md transition-shadow cursor-pointer group">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className={`p-2 rounded-lg ${cat.bg}`}>
                      <Icon className={`h-5 w-5 ${cat.color}`} />
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <CardTitle className="text-base mt-3">{cat.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm">
                    {cat.description}
                  </CardDescription>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
