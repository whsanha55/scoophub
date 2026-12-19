import { clearAuthCookie, isSameOrigin, isSecure } from "@/shared/lib/auth-config";

// 백엔드 logout 엔드포인트가 없으므로 프론트에서 access_token 쿠키를 만료시킨다.
// proxy가 /api/auth/logout 을 rewrite 제외(API_REWRITE_EXCLUDE)하므로 이 라우트로 도달한다.
// POST 만 받는다(GET 은 Next 가 405) — 다른 사이트의 링크·<img> 로 로그아웃되지 않게(#433).
// 이 사이트에서 보낸 요청(Origin/Referer)일 때만, 심을 때(auth/callback)와 같은 속성으로 지운다.
export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return new Response(null, { status: 403 });
  }
  // 303 → 브라우저가 GET / 로 이동. 상대 경로 Location — 운영 reverse proxy 뒤에서 req.url host가
  // 내부 bind(0.0.0.0:20020)로 잡혀 절대 URL 사용 시 잘못된 host로 redirect됨.
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/",
      "Set-Cookie": clearAuthCookie(isSecure(req)),
    },
  });
}
