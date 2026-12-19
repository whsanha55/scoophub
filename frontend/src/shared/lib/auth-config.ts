// 인증/프록시 공용 상수. proxy.ts(Next 16)와 route handler가 함께 사용.
// server-only 미사용 — proxy(node runtime)가 import해야 하므로.

export const API_URL = process.env.API_URL || "http://localhost:20010";

// 백엔드가 callback에서 심는 JWT 쿠키명. proxy가 이 쿠키를 읽어
// Authorization: Bearer 로 변환해 백엔드 API에 주입.
export const AUTH_COOKIE_NAME =
  process.env.AUTH_COOKIE_NAME || "access_token";

// 프론트 route handler가 소유한 /api 경로 — proxy rewrite 대상에서 제외.
// (proxy는 filesystem route보다 먼저 실행되므로, 제외하지 않으면 백엔드로 rewrite되어 도달 불가)
export const API_REWRITE_EXCLUDE = ["/api/auth/logout", "/api/quant/probability"];

// 백엔드로 rewrite는 하되 Authorization 주입은 제외할 경로.
// (OAuth state/JWT 발급 자체를 백엔드가 처리)
export const API_TOKEN_EXCLUDE = ["/api/auth/login", "/api/auth/callback"];

// cookie 헤더를 그대로 백엔드로 통과시킬 /api 경로.
// (callback은 백엔드가 oauth_state 쿠키로 state 검증 — proxy의 cookie delete 제외)
export const API_COOKIE_PASSTHROUGH = ["/api/auth/callback"];

// 첫 값만 본다 — 프록시를 여러 번 거치면 "https, http" 처럼 쉼표 목록으로 온다(맨 앞이 브라우저 쪽)
const firstHeader = (req: Request, name: string) => req.headers.get(name)?.split(",")[0].trim() || null;

// 브라우저와의 연결이 https 인가(쿠키 Secure)
export const isSecure = (req: Request): boolean =>
  new URL(req.url).protocol === "https:" || firstHeader(req, "x-forwarded-proto") === "https";

// 요청을 보낸 페이지가 이 사이트인가 — Origin(없으면 Referer)의 hostname 이 요청 hostname 과 같을 때만
// (포트·대소문자는 비교하지 않음 — 프록시가 ":443" 을 붙여 넘겨도 같게).
// 운영 reverse proxy 뒤에서는 req.url host 가 내부 bind 라 x-forwarded-host(없으면 Host)와 비교한다
export function isSameOrigin(req: Request): boolean {
  const from = req.headers.get("origin") || req.headers.get("referer");
  const host = firstHeader(req, "x-forwarded-host") || req.headers.get("host");
  if (!from || !host) return false;
  try {
    return new URL(from).hostname === new URL(`http://${host}`).hostname;
  } catch {
    return false; // "null" 등
  }
}

// 인증 쿠키 속성 — 심을 때와 지울 때가 같아야 브라우저가 같은 쿠키로 본다
const cookieAttrs = (secure: boolean) => `Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;

// JWT payload 의 exp(초). 못 읽으면 null
function jwtExp(token: string): number | null {
  try {
    const exp = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()).exp;
    return typeof exp === "number" ? exp : null;
  } catch {
    return null;
  }
}

// 로그인 쿠키. 수명은 토큰 만료(exp)와 같게 — 따로 설정값을 두지 않아 둘이 어긋나지 않는다(브라우저를 꺼도 유지).
// exp 를 못 읽으면 세션 쿠키
export function authCookie(token: string, secure: boolean, nowMs = Date.now()): string {
  const exp = jwtExp(token);
  const left = exp === null ? 0 : Math.floor(exp - nowMs / 1000);
  const life = left > 0 ? `; Max-Age=${left}; Expires=${new Date(exp! * 1000).toUTCString()}` : "";
  return `${AUTH_COOKIE_NAME}=${token}; ${cookieAttrs(secure)}${life}`;
}

export const clearAuthCookie = (secure: boolean): string =>
  `${AUTH_COOKIE_NAME}=; ${cookieAttrs(secure)}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
