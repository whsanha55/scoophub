import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  API_URL,
  AUTH_COOKIE_NAME,
  API_REWRITE_EXCLUDE,
  API_TOKEN_EXCLUDE,
  API_COOKIE_PASSTHROUGH,
} from "@/shared/lib/auth-config";

// Next 16: middleware.ts → proxy.ts. 인증 가드 + /api/* 프록시(Bearer 주입) 통합.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;

  // 1. /api/* → 백엔드 rewrite + 인증 헤더 주입
  if (pathname.startsWith("/api/")) {
    // 프론트 route handler 소유 경로는 rewrite하지 않고 filesystem route로 통과
    if (API_REWRITE_EXCLUDE.includes(pathname)) {
      return NextResponse.next();
    }

    const headers = new Headers(request.headers);
    // callback은 백엔드가 oauth_state 쿠키로 state 검증하므로 cookie 통과.
    // 그 외 /api/*는 원본 쿠키 백엔드 유출 방지를 위해 삭제.
    if (!API_COOKIE_PASSTHROUGH.includes(pathname)) {
      headers.delete("cookie");
    }
    if (!API_TOKEN_EXCLUDE.includes(pathname) && token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const backendUrl = new URL(`${pathname}${search}`, API_URL);
    return NextResponse.rewrite(backendUrl, { request: { headers } });
  }

  // 2. 페이지: 비로그인도 (app) 페이지 조회 허용. mutation UI는 클라이언트에서 is_super 상태로 게이트 (useAuth 훅).
  // /login 은 쿠키가 있어도 막지 않는다 — 쿠키가 토큰 만료(최대 1년)까지 남아서, 무효가 된 토큰(비밀키 교체 등)이면
  // 다시 로그인해 쿠키를 바꿀 길이 /login 뿐이다.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)"],
};
