package com.scoophub.auth.service

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Service
import java.security.SecureRandom
import java.sql.Timestamp
import java.time.Clock
import java.util.Base64

private val log = KotlinLogging.logger {}

/**
 * OAuth 로그인 1회용 code (#221) — 콜백이 JWT 를 URL 에 싣지 않고 60초 짜리 code 를 건넨다.
 * 교환은 `DELETE … WHERE used_at IS NULL AND expires_at > now() RETURNING token` 한 문장이라 동시 요청에도 정확히 한 번만 성공하고,
 * 쓴 행(토큰)은 그 자리에서 사라진다 — 토큰 수명이 길어(최대 1년) 유효한 JWT 를 DB 에 평문으로 남기지 않게.
 * 교환되지 않고 만료된 행은 발급 때마다 치운다(별도 잡 없음).
 */
@Service
class AuthOneTimeCodeService(
    private val jdbc: JdbcClient,
    private val clock: Clock,
) {
    private val random = SecureRandom()

    fun issue(token: String): String {
        val now = clock.instant()
        val code =
            Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(CODE_BYTES).also(random::nextBytes))
        val deleted =
            jdbc.sql("DELETE FROM auth_one_time_code WHERE expires_at < :cutoff")
                .param("cutoff", Timestamp.from(now.minusSeconds(TTL_SECONDS)))
                .update()
        if (deleted > 0) {
            log.debug { "one-time code cleanup: $deleted rows" }
        }
        jdbc.sql("INSERT INTO auth_one_time_code (code, token, expires_at) VALUES (:code, :token, :expiresAt)")
            .param("code", code)
            .param("token", token)
            .param("expiresAt", Timestamp.from(now.plusSeconds(TTL_SECONDS)))
            .update()
        return code
    }

    /** 성공 시 토큰, 재사용·만료·미발급 code 면 null */
    fun exchange(code: String): String? =
        jdbc.sql(
            """
            DELETE FROM auth_one_time_code
            WHERE code = :code AND used_at IS NULL AND expires_at > :now
            RETURNING token
            """.trimIndent(),
        ).param("now", Timestamp.from(clock.instant())).param("code", code).query(String::class.java).optional().orElse(null)

    companion object {
        const val TTL_SECONDS = 60L
        private const val CODE_BYTES = 32
    }
}
