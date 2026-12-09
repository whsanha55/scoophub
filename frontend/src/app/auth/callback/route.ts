import { API_URL, AUTH_COOKIE_NAME } from "@/shared/lib/auth-config";

// 백엔드 OAuth callback이 ?code=<1회용 code> 로 redirect해 온다 (#221).
// 이 route handler가 서버 간 POST /api/auth/exchange 로 JWT 로 바꿔 HttpOnly 쿠키에 심고 홈으로 간다 —
// JWT 가 URL·브라우저에 노출되지 않고, 검증 없이 심던 login CSRF 도 닫힌다.
// proxy가 access_token 쿠키를 읽어 백엔드 API에 Authorization: Bearer *** 주입.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  // 상대 경로 Location — 운영 reverse proxy 뒤에서 req.url host가
  // 내부 bind(0.0.0.0:20020)로 잡혀 절대 URL 사용 시 잘못된 host로 redirect됨.
  const redirect = (to: string) =>
    new Response(null, {
      status: 302,
      headers: { Location: to },
    });

  if (!code) {
    return redirect("/login?error=missing_code");
  }

  let token: string | null = null;
  try {
    const res = await fetch(`${API_URL}/api/auth/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const body = await res.json();
      token = body?.data?.token ?? null;
    }
  } catch {
    // 백엔드 미응답 — 아래에서 로그인 페이지로
  }

  if (!token) {
    return redirect("/login?error=exchange_failed");
  }

  const secure =
    url.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  const cookie = `${AUTH_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;

  return new Response(null, {
    status: 302,
    headers: {
      Location: "/",
      "Set-Cookie": cookie,
    },
  });
}
