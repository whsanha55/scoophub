"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/shared/hooks/use-auth";
import type { KakaoMapProps } from "../lib/kakao-map";
import { HomeCompare } from "./home-compare";

// /where-to-live 페이지의 화면. 카카오 JavaScript 키는 서버 페이지(app/(app)/where-to-live/page)가 실행 환경 변수에서
// 읽어 props 로 내려준다 — 빌드 때 번들에 묶이지 않게.
export function WhereToLivePage({ kakaoJsKey, kakaoJsSdkUrl }: KakaoMapProps) {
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
  return <HomeCompare kakaoJsKey={kakaoJsKey} kakaoJsSdkUrl={kakaoJsSdkUrl} />;
}
