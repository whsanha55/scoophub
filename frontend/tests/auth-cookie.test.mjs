import assert from "node:assert/strict";
import { test } from "node:test";

const { authCookie, clearAuthCookie } = await import("../src/shared/lib/auth-config.ts");

const jwt = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
const NOW = Date.parse("2026-12-19T00:00:00Z");

test("로그인 쿠키 수명은 JWT exp 와 같고, exp 를 못 읽으면 세션 쿠키", () => {
  const exp = NOW / 1000 + 8760 * 3600;
  const c = authCookie(jwt({ sub: "1", exp }), true, NOW);
  assert.match(c, /^access_token=h\..+\.s; Path=\/; HttpOnly; SameSite=Lax; Secure; Max-Age=31536000; Expires=Sun, 19 Dec 2027 00:00:00 GMT$/);
  for (const bad of ["not-a-jwt", jwt({ sub: "1" }), jwt({ exp: NOW / 1000 - 1 })]) {
    assert.equal(authCookie(bad, false, NOW), `access_token=${bad}; Path=/; HttpOnly; SameSite=Lax`);
  }
});

test("로그아웃은 같은 Path·속성으로 만료", () => {
  assert.equal(clearAuthCookie(true), "access_token=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT");
});

test("로그아웃은 같은 사이트의 POST 만 쿠키를 지움(#433)", async () => {
  await import("./helpers/alias-hooks.mjs");
  const route = await import("../src/app/api/auth/logout/route.ts");
  assert.equal(route.GET, undefined); // GET 은 Next 가 405 — 링크·<img> 로는 지워지지 않음

  const post = (headers) =>
    route.POST(new Request("http://0.0.0.0:20020/api/auth/logout", {
      method: "POST",
      headers: { "x-forwarded-host": "scoophub.gonamu.com", "x-forwarded-proto": "https, http", ...headers },
    }));
  for (const h of [{ origin: "https://evil.example" }, { referer: "https://evil.example/x" }, { origin: "null" }, {}]) {
    const res = await post(h);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get("set-cookie"), null);
  }
  for (const h of [{ origin: "https://scoophub.gonamu.com" }, { referer: "https://scoophub.gonamu.com/forbidden" }, { origin: "https://ScoopHub.gonamu.com", "x-forwarded-host": "scoophub.gonamu.com:443" }]) {
    const res = await post(h);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/");
    assert.equal(res.headers.get("set-cookie"), clearAuthCookie(true)); // 쉼표 목록 첫 값 https → Secure, Max-Age=0
  }
});

test("Secure 판단은 x-forwarded-proto 첫 값 기준", async () => {
  const { isSecure } = await import("../src/shared/lib/auth-config.ts");
  const req = (p) => new Request("http://0.0.0.0:20020/", { headers: p ? { "x-forwarded-proto": p } : {} });
  assert.deepEqual(["https", "https, http", "http, https", "http", null].map((p) => isSecure(req(p))), [true, true, false, false, false]);
});
