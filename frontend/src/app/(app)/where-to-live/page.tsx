"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/shared/hooks/use-auth";
import { HomeCompare } from "@/domains/home/components/home-compare";

export default function WhereToLivePage() {
  const { user, loading: authLoading } = useAuth();

  if (authLoading) return <Skeleton className="h-40 rounded-xl" />;
  // 비교 노트는 내 입력값·측정값을 담아 관리자 전용이다 (API 도 super 전용).
  if (!user?.is_super) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        사는곳 비교는 관리자 로그인 후 사용할 수 있습니다
      </div>
    );
  }
  return <HomeCompare />;
}
