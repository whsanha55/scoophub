package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.auth.JwtService
import com.scoophub.home.enums.HomeApiKindEnum
import com.scoophub.home.facade.HomeFacade
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomePoint
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.matchesPattern
import org.hamcrest.Matchers.nullValue
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate

/**
 * 지하철로 이어지지 않는 칸의 대중교통 추정 — 카카오 대중교통을 칸마다 딱 한 번 부르고, 일일 상한은 TRANSIT 으로 예약한다.
 * 시간표와 달리 실패를 추정값으로 바꾸지 않고 그대로 알린다(429·502)
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeEstimateTest @Autowired constructor(
    private val facade: HomeFacade,
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    /** 2026-12-15(화) 07:30 KST */
    private val today = LocalDate.of(2026, 12, 15)
    private val queriedAt = Instant.parse("2026-12-14T22:30:00Z")

    private val pin = HomePoint("핀", 37.499, 127.000)
    private val destination = HomePoint("목적지", 37.511, 127.020)

    @BeforeEach
    fun setUp() {
        jdbcClient.sql("DELETE FROM home_api_usage").update()
        clock.fix(queriedAt)
    }

    @AfterEach
    fun tearDown() {
        clock.flow()
    }

    private fun usageCount(kind: HomeApiKindEnum): Int? =
        jdbcClient.sql("SELECT call_count FROM home_api_usage WHERE usage_date = :date AND api_kind = :kind")
            .param("date", today)
            .param("kind", kind.name)
            .query(Int::class.java)
            .optional()
            .orElse(null)

    private fun fillTransitQuota(date: LocalDate) {
        jdbcClient.sql("INSERT INTO home_api_usage (usage_date, api_kind, call_count) VALUES (:date, 'TRANSIT', 1000)")
            .param("date", date)
            .update()
    }

    private fun stubRoute(route: KakaoTransitRoute) {
        every { transitClient.fastestRoute(127.000, 37.499, 127.020, 37.511) } returns route
    }

    private fun stubFailure(failure: RuntimeException) {
        every { transitClient.fastestRoute(127.000, 37.499, 127.020, 37.511) } throws failure
    }

    private fun postEstimate() = mockMvc.post("/api/home/timetable/estimate") {
        header("Authorization", "Bearer ${jwtService.create("admin@test.com", true)}")
        contentType = MediaType.APPLICATION_JSON
        content = """
            {"pin": {"name": "핀", "lat": 37.499, "lng": 127.000},
             "destination": {"name": "목적지", "lat": 37.511, "lng": 127.020}}
        """
    }

    @Test
    fun `핀 → 목적지를 카카오 대중교통으로 한 번만 부르고 가장 빠른 경로를 분으로 돌려준다`() {
        // given — 1,380초 → 23분
        stubRoute(KakaoTransitRoute(1380, 1))

        // when
        val estimate = facade.estimate(pin, destination)

        // then
        assertThat(estimate.minutes).isEqualTo(23)
        assertThat(estimate.transitSections).isEqualTo(1)
        assertThat(estimate.queriedAt).isEqualTo(queriedAt)
        verify(exactly = 1) { transitClient.fastestRoute(any(), any(), any(), any()) }
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1)
    }

    @Test
    fun `경로가 없으면 시간·탑승 구간이 비고 사용량은 부른 만큼 센다`() {
        // given
        stubFailure(KakaoRouteNotFoundException("대중교통 경로 없음"))

        // when
        val estimate = facade.estimate(pin, destination)

        // then
        assertThat(estimate.minutes).isNull()
        assertThat(estimate.transitSections).isNull()
        assertThat(estimate.queriedAt).isEqualTo(queriedAt)
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1)
    }

    @Test
    fun `일일 상한에 닿으면 카카오를 부르지 않고 429 를 던진다`() {
        // given
        fillTransitQuota(today)

        // when
        val exception = assertThrows<ResponseStatusException> { facade.estimate(pin, destination) }

        // then — 거절된 호출은 세지 않는다
        assertThat(exception.statusCode.value()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value())
        assertThat(exception.reason).isEqualTo("오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요.")
        verify(exactly = 0) { transitClient.fastestRoute(any(), any(), any(), any()) }
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1000)
    }

    @Test
    fun `카카오가 실패하면 502 를 던지고 부른 호출은 센다`() {
        // given
        stubFailure(KakaoApiException(503, "HTTP 503"))

        // when
        val exception = assertThrows<ResponseStatusException> { facade.estimate(pin, destination) }

        // then — 시간표와 같이 부른 호출은 실패해도 센다(카카오 쪽에서 이미 쓰였을 수 있다)
        assertThat(exception.statusCode.value()).isEqualTo(HttpStatus.BAD_GATEWAY.value())
        assertThat(exception.reason).isEqualTo("대중교통 경로 조회에 실패했습니다")
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1)
    }

    @Test
    fun `카카오가 429 를 주면 장애(502) 가 아니라 한도 소진(429) 으로 던진다`() {
        // given — 카카오 쪽 무료 쿼터가 다 됐다(우리 일일 상한과 따로 세어지는 경우)
        stubFailure(KakaoApiException(429, "HTTP 429"))

        // when
        val exception = assertThrows<ResponseStatusException> { facade.estimate(pin, destination) }

        // then — 오늘은 더 못 잰다는 같은 안내이다. 부른 호출은 센다
        assertThat(exception.statusCode.value()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value())
        assertThat(exception.reason).isEqualTo("오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요.")
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1)
    }

    @Test
    fun `POST estimate 는 분·탑승 구간 수(transit_sections)·조회 시각(KST)을 돌려준다`() {
        // given — JWT 검증은 실제 시계를 본다
        clock.flow()
        stubRoute(KakaoTransitRoute(1380, 2))

        // when / then — 조회 시각은 KST 오프셋이 붙은 ISO-8601이다
        postEstimate().andExpect {
            status { isOk() }
            jsonPath("$.data.minutes") { value(23) }
            jsonPath("$.data.transit_sections") { value(2) }
            jsonPath("$.data.method") { value("transit") }
            jsonPath("$.data.queried_at") { value(matchesPattern(QUERIED_AT_PATTERN)) }
        }
    }

    @Test
    fun `POST estimate 는 경로가 없으면 minutes 를 비워 돌려준다`() {
        // given
        clock.flow()
        stubFailure(KakaoRouteNotFoundException("대중교통 경로 없음"))

        // when / then — 키는 남긴다
        postEstimate().andExpect {
            status { isOk() }
            jsonPath("$.data.minutes") { value(nullValue()) }
            jsonPath("$.data.transit_sections") { value(nullValue()) }
            jsonPath("$.data.method") { value("transit") }
        }
    }

    @Test
    fun `POST estimate 는 일일 상한이면 429, 카카오 실패면 502 를 우리말 detail 로 준다`() {
        // given — JWT 검증은 실제 시계를 보므로 흐르는 시계의 오늘(KST)을 채운다
        clock.flow()
        fillTransitQuota(HomeKst.today(clock))

        // when / then
        postEstimate().andExpect {
            status { isTooManyRequests() }
            jsonPath("$.detail") { value("오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요.") }
        }

        // given
        jdbcClient.sql("DELETE FROM home_api_usage").update()
        stubFailure(KakaoApiException(null, "요청 실패(HttpTimeoutException)"))

        // when / then
        postEstimate().andExpect {
            status { isBadGateway() }
            jsonPath("$.detail") { value("대중교통 경로 조회에 실패했습니다") }
        }
    }

    companion object {
        private const val QUERIED_AT_PATTERN = """\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00"""
    }
}
