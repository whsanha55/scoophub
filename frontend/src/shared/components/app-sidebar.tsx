"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  TrendingUp,
  Tag,
  Home,
  Cloud,
  Wrench,
  Gamepad2,
  Calculator,
  Activity,
  CalendarDays,
  MessageSquareQuote,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { useAuth } from "@/shared/hooks/use-auth";

// 2026-11-30 기술 트렌드(hacker-news·github·arxiv·devto·youtube·뉴스레터) 그룹 제거.
const navItems = [
  { title: "주식", href: "/stock", icon: TrendingUp },
  { title: "퀀트", href: "/quant", icon: Activity },
  { title: "핫딜", href: "/hotdeal", icon: Tag },
  { title: "사는곳", href: "/where-to-live", icon: Home },
  { title: "날씨", href: "/weather", icon: Cloud },
  { title: "이벤트 보드", href: "/suto", icon: CalendarDays },
  { title: "Toneforge", href: "/toneforge", icon: MessageSquareQuote },
  { title: "게임", href: "/game", icon: Gamepad2 },
  { title: "계산기", href: "/calculators", icon: Calculator },
  { title: "시스템 관리", href: "/system", icon: Wrench },
];

function AppSidebar() {
  const pathname = usePathname();
  // 비로그인(user=null)은 '시스템 관리'를 숨김. '핫딜'은 개인 추천 피드라, '사는곳'·'Toneforge'는 관리자 전용 개인 도구라
  // 관리자에게만 노출.
  const { user } = useAuth();
  const visibleNavItems = navItems.filter((item) => {
    if (item.href === "/system") return Boolean(user);
    if (item.href === "/hotdeal") return Boolean(user?.is_super);
    if (item.href === "/where-to-live") return Boolean(user?.is_super);
    if (item.href === "/toneforge") return Boolean(user?.is_super);
    return true;
  });

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-border px-4 py-3">
        <Link href="/stock" className="flex items-center gap-2 cursor-pointer">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
            S
          </div>
          <span className="text-lg font-semibold">ScoopHub</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {visibleNavItems.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  render={<Link href={item.href} />}
                  isActive={pathname.startsWith(item.href)}
                  className="cursor-pointer transition-colors duration-200"
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
    </Sidebar>
  );
}

function Header() {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-border bg-background px-4">
      <SidebarTrigger className="cursor-pointer transition-colors duration-200" />
      <Separator orientation="vertical" className="h-6" />
      <div className="flex-1" />
      <ThemeToggle />
    </header>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Header />
        <main className="flex-1 overflow-auto p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
