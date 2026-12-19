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
