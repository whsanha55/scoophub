package com.scoophub.auth

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.auth.repository.UserRepository
import com.scoophub.auth.service.AuthOneTimeCodeService
import com.scoophub.external.google.client.GoogleOAuthClient
import com.scoophub.external.google.dto.GoogleUserInfo
import com.scoophub.global.auth.JwtService
import com.scoophub.global.auth.SuperOnly
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.startsWith
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.client.RestClientException
import tools.jackson.databind.json.JsonMapper

/** legacy tests/test_auth.py 포팅 */
@SpringBootTest(
    properties = [
        "scoophub.auth.allowed-emails=alice@example.com,bob@example.com",
        "scoophub.auth.super-emails=alice@example.com",
        "scoophub.auth.bypass=false",
        "scoophub.auth.redirect-url=http://localhost:3000/auth/callback",
    ],
)
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, AuthControllerTest.ProbeController::class)
class AuthControllerTest @Autowired constructor(
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val userRepository: UserRepository,
    private val oneTimeCodes: AuthOneTimeCodeService,
    private val jdbcClient: JdbcClient,
    private val jsonMapper: JsonMapper,
) {
    @MockkBean
    private lateinit var googleOAuthClient: GoogleOAuthClient

    /** 공개 GET / super 전용 mutation 을 흉내내는 테스트용 엔드포인트 */
    @RestController
    class ProbeController {
        @GetMapping("/test/public")
        fun public() = "ok"

        @SuperOnly
        @PostMapping("/test/super")
        fun superOnly() = "ok"
    }

    @BeforeEach
    fun cleanUsers() = userRepository.deleteAllInBatch()

    private fun bearer(email: String, isSuper: Boolean) = "Bearer ${jwtService.create(email, isSuper)}"

    private fun ResultActionsDsl.detail(expected: String) = andExpect { jsonPath("$.detail") { value(expected) } }

    @Nested
    inner class Jwt {
        @Test
        fun `발급한 토큰을 다시 검증하면 email, is_super 복원`() {
            val user = jwtService.decode(jwtService.create("x@y.com", true))

            assertThat(user?.email).isEqualTo("x@y.com")
            assertThat(user?.isSuper).isTrue()
        }

        @Test
        fun `잘못된 토큰은 null`() {
            assertThat(jwtService.decode("not-a-jwt")).isNull()
        }
    }

    @Nested
    inner class RouteProtection {
        @Test
        fun `공개 GET 은 토큰 없이 200`() {
            mockMvc.get("/test/public").andExpect { status { isOk() } }
        }

        @Test
        fun `공개 GET 은 잘못된 토큰이어도 200 - 만료 쿠키 UI 보호`() {
            mockMvc.get("/test/public") { header("Authorization", "Bearer expired.or.broken") }
                .andExpect { status { isOk() } }
        }

        @Test
        fun `super 전용 - 토큰 없으면 401`() {
            mockMvc.post("/test/super").andExpect { status { isUnauthorized() } }.detail("not authenticated")
        }

        @Test
        fun `super 전용 - 잘못된 토큰이면 401`() {
            mockMvc.post("/test/super") { header("Authorization", "Bearer broken") }
                .andExpect { status { isUnauthorized() } }.detail("invalid or expired token")
        }

        @Test
        fun `super 전용 - 일반 사용자는 403`() {
            mockMvc.post("/test/super") { header("Authorization", bearer("bob@example.com", false)) }
                .andExpect { status { isForbidden() } }.detail("super user only")
        }

        @Test
        fun `super 전용 - super 사용자는 200`() {
            mockMvc.post("/test/super") { header("Authorization", bearer("alice@example.com", true)) }
                .andExpect { status { isOk() } }
        }

        @Test
        fun `API 문서는 공개`() {
            mockMvc.get("/docs").andExpect { status { is3xxRedirection() } }
            mockMvc.get("/openapi.json").andExpect { status { isOk() } }
        }

        @Test
        fun `없는 경로는 404 detail 바디`() {
            mockMvc.get("/api/nope").andExpect {
                status { isNotFound() }
                jsonPath("$.detail") { exists() }
            }
        }
    }

    @Nested
    inner class Me {
        @Test
        fun `토큰 없으면 401`() {
            mockMvc.get("/api/auth/me").andExpect { status { isUnauthorized() } }.detail("not authenticated")
        }

        @Test
        fun `유효한 토큰이면 사용자 정보`() {
            mockMvc.get("/api/auth/me") { header("Authorization", bearer("alice@example.com", true)) }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.success") { value(true) }
                    jsonPath("$.data.email") { value("alice@example.com") }
                    jsonPath("$.data.is_super") { value(true) }
                    jsonPath("$.error") { value(null) }
                    jsonPath("$.meta.requested_at") { exists() }
                }
        }
    }

    @Nested
    inner class OAuthFlow {
        @Test
        fun `login 은 Google 로 307 리다이렉트하고 state 쿠키 설정`() {
            // given
            every { googleOAuthClient.authorizeUrl(any()) } returns
                "https://accounts.google.com/o/oauth2/v2/auth?state=s"

            // when & then
            mockMvc.get("/api/auth/login").andExpect {
                status { isTemporaryRedirect() }
                header { string("Location", startsWith("https://accounts.google.com")) }
                header { string("Set-Cookie", containsString("oauth_state=")) }
                header { string("Set-Cookie", containsString("HttpOnly")) }
            }
        }

        @Test
        fun `state 불일치면 400`() {
            mockMvc.get("/api/auth/callback?code=c&state=x") { cookie(jakarta.servlet.http.Cookie("oauth_state", "y")) }
                .andExpect { status { isBadRequest() } }.detail("invalid oauth state")
        }

        @Test
        fun `허용되지 않은 이메일은 403`() {
            // given
            every { googleOAuthClient.exchangeCode("c") } returns
                GoogleUserInfo("stranger@example.com", "Stranger")

            // when & then
            callback().andExpect { status { isForbidden() } }.detail("email not allowed")
            assertThat(userRepository.findByEmail("stranger@example.com")).isNull()
        }

        @Test
        fun `provider 오류면 502`() {
            // given
            every { googleOAuthClient.exchangeCode("c") } throws RestClientException("boom")

            // when & then
            callback().andExpect { status { isBadGateway() } }.detail("oauth provider error")
        }

        @Test
        fun `성공하면 1회용 code 로 리다이렉트, 교환하면 정확히 한 번 JWT 를 주고 super 사용자 upsert`() {
            // given
            every { googleOAuthClient.exchangeCode("c") } returns GoogleUserInfo("alice@example.com", "Alice")

            // when: 콜백 → ?code= (JWT 는 URL 에 없다)
            val location = callback().andExpect { status { isTemporaryRedirect() } }
                .andReturn().response.getHeader("Location")!!
            assertThat(location).startsWith("http://localhost:3000/auth/callback?code=")
            val code = location.substringAfter("code=")
            assertThat(code).doesNotStartWith("eyJ").doesNotContain(".")

            // 교환 1회차 → JWT
            val token = exchange(code).andExpect { status { isOk() } }
                .andReturn().response.getContentAsString().let { jsonMapper.readTree(it).at("/data/token").asString() }
            assertThat(jwtService.decode(token)?.email).isEqualTo("alice@example.com")
            val user = requireNotNull(userRepository.findByEmail("alice@example.com"))
            assertThat(user.name).isEqualTo("Alice")
            assertThat(user.isSuper).isTrue()

            // 교환한 행은 지워져 토큰이 DB 에 남지 않는다
            assertThat(oneTimeCodes.exchange(code)).isNull()
            assertThat(
                jdbcClient.sql("SELECT count(*) FROM auth_one_time_code WHERE code = :code").param("code", code)
                    .query(Long::class.java).single(),
            ).isZero()

            // 교환 2회차 · 없는 code → 401 (1회용)
            exchange(code).andExpect { status { isUnauthorized() } }.detail("invalid or expired code")
            exchange("nope").andExpect { status { isUnauthorized() } }.detail("invalid or expired code")
        }

        @Test
        fun `만료된 code 는 교환되지 않고 발급 때 치운다`() {
            // given: 2분 전에 만료된 행을 직접 넣는다
            jdbcClient.sql(
                "INSERT INTO auth_one_time_code (code, token, expires_at) VALUES ('old', 't', now() - interval '2 minutes')",
            ).update()
            oneTimeCodes.issue("fresh-token")

            // when & then
            assertThat(oneTimeCodes.exchange("old")).isNull()
            assertThat(jdbcClient.sql("SELECT count(*) FROM auth_one_time_code WHERE code = 'old'").query(Long::class.java).single())
                .isZero()
        }

        @Test
        fun `일반 사용자 upsert 는 is_super false, 재로그인해도 1건`() {
            // given
            every { googleOAuthClient.exchangeCode("c") } returns GoogleUserInfo("bob@example.com", "Bob")
            callback()
            every { googleOAuthClient.exchangeCode("c") } returns GoogleUserInfo("bob@example.com", "Bob2")

            // when
            callback()

            // then
            val user = requireNotNull(userRepository.findByEmail("bob@example.com"))
            assertThat(user.name).isEqualTo("Bob2")
            assertThat(user.isSuper).isFalse()
            assertThat(userRepository.count()).isEqualTo(1)
        }

        private fun callback() =
            mockMvc.get("/api/auth/callback?code=c&state=s") { cookie(jakarta.servlet.http.Cookie("oauth_state", "s")) }

        private fun exchange(code: String): ResultActionsDsl =
            mockMvc.post("/api/auth/exchange") {
                contentType = org.springframework.http.MediaType.APPLICATION_JSON
                content = """{"code":"$code"}"""
            }
    }
}
