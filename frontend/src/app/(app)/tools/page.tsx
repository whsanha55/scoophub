import type { Metadata } from "next";
import Link from "next/link";
import { Wrench, ArrowRight } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "생활 도구",
  description:
    "디데이, 글자수 세기, 비밀번호 생성기, 로또, 룰렛, 사다리타기 — 일상에 필요한 무료 생활 도구 모음.",
};

const TOOLS = [
  {
    label: "글자수 세기",
    description: "공백 포함/제외, 한글 글자수",
    href: "/tools/char-count",
  },
  {
    label: "디데이 계산기",
    description: "기념일·마감일 디데이 계산",
    href: "/tools/d-day",
  },
  {
    label: "비밀번호 생성기",
    description: "안전한 랜덤 비밀번호",
    href: "/tools/password",
  },
  { label: "로또 번호 생성기", description: "1~45 중 6개 추첨", href: "/tools/lotto" },
  { label: "룰렛 돌리기", description: "항목 추가 후 랜덤 추첨", href: "/tools/roulette" },
];

export default function ToolsIndexPage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <Wrench className="h-6 w-6 text-tone-orange-fg" />
          <h1 className="text-2xl md:text-3xl font-bold">생활 도구</h1>
        </div>
        <p className="text-muted-foreground">
          일상에 필요한 계산기와 유틸리티 도구를 순차적으로 추가하고 있어요.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((tool) => {
          const inner = (
            <>
              <CardHeader className="py-4 px-5">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">
                    {tool.label}
                  </CardTitle>
                  {tool.href ? (
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  ) : (
                    <span className="text-xs text-muted-foreground">준비 중</span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="pt-0 px-5 pb-4">
                <CardDescription className="text-xs">
                  {tool.description}
                </CardDescription>
              </CardContent>
            </>
          );

          return tool.href ? (
            <Link key={tool.label} href={tool.href}>
              <Card className="h-full hover:shadow-sm transition-shadow cursor-pointer group">
                {inner}
              </Card>
            </Link>
          ) : (
            <Card key={tool.label} className="h-full opacity-60">
              {inner}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
