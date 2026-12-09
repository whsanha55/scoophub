-- V52: OAuth 로그인 1회용 code (#221) — 콜백이 JWT 를 URL 에 실지 않고 60초 짜리 1회용 code 로 건넨다.
-- 프론트 /auth/callback route handler 가 서버 간 POST /api/auth/exchange 로 JWT 로 바꿔 HttpOnly 쿠키에 심는다.
CREATE TABLE auth_one_time_code (
    code        TEXT PRIMARY KEY,
    token       TEXT NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_auth_one_time_code_expires ON auth_one_time_code (expires_at);
