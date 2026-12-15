package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.KakaoWalkClient
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.global.auth.JwtService
import com.scoophub.home.HomeSubwayFixture.S1
import com.scoophub.home.HomeSubwayFixture.S2
import com.scoophub.home.HomeSubwayFixture.S3
import com.scoophub.home.HomeSubwayFixture.S4
import com.scoophub.home.service.HomeTimetableService
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeSubwayRide
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant
import java.time.LocalDate

/**
 * 핀 × 목적지 시간표 — 가장 가까운 역 접근(도보·대중교통·추정), 역→역(배차 절반 대기), 참고용 역, 호출 수.
 * 노선도는 [HomeSubwayFixture]. 핀은 역1 남쪽 약 111m, 목적지는 역4 북쪽 약 111m 에 둔다
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeTimetableTest @Autowired constructor(
    private val timetableService: HomeTimetableService,
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    transactionTemplate: TransactionTemplate,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var walkClient: KakaoWalkClient

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    /** 2026-12-15(화) 07:30 KST */
    private val today = LocalDate.of(2026, 12, 15)

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        HomeSubwayFixture.insert(jdbcClient)
        clock.fix(Instant.parse("2026-12-14T22:30:00Z"))
        // 핀 → 역1 은 200초, 역4 → 목적지는 150초
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } returns 200
        every { walkClient.walkSeconds(127.020, 37.510, 127.020, 37.511) } returns 150
    }

    @AfterEach
    fun tearDown() {
        clock.flow()
    }

    private fun note(pinLat: Double = 37.499): Triple<Long, Long, Long> {
        val noteId = fixtures.insertNote()
        val candidateId = fixtures.insertCandidate(noteId, lat = pinLat, lng = 127.000)
        val destinationId = fixtures.insertDestination(noteId, lat = 37.511, lng = 127.020)
        return Triple(noteId, candidateId, destinationId)
    }

    private fun usageCount(kind: String): Int? =
        jdbcClient.sql("SELECT call_count FROM home_api_usage WHERE usage_date = :date AND api_kind = :kind")
            .param("date", today)
            .param("kind", kind)
            .query(Int::class.java)
            .optional()
            .orElse(null)

    @Test
    fun `칸은 핀 도보 + 승강장 + 역에서 역 + 승강장 + 목적지 도보다`() {
        // given
        val (noteId, candidateId, destinationId) = note()

        // when
        val timetable = timetableService.compute(noteId)

        // then — 200 + 120 + 900(역1→역4, 환승 1회) + 120 + 150 = 1490초
        val pin = timetable.pins.single()
        assertThat(pin.access.station.station.id).isEqualTo(S1)
        assertThat(pin.access.method).isEqualTo(HomeAccessMethod.WALK)
        assertThat(timetable.destinations.single().access.station.station.id).isEqualTo(S4)
        val cell = timetable.cells.single()
        assertThat(cell.candidateId to cell.destinationId).isEqualTo(candidateId to destinationId)
        assertThat(cell.seconds).isEqualTo(1490)
        assertThat(cell.ride).isEqualTo(HomeSubwayRide(900, 1))
        assertThat(cell.estimated).isFalse()
        assertThat(usageCount(HomeTimetableService.API_KIND_WALK)).isEqualTo(2)
    }

    @Test
    fun `핀 쪽 참고용 역 3개는 공식으로만 추정하고 기본 경로보다 빠를 때만 표시한다`() {
        // given — 역2 까지 889.2m: × 1.3 ÷ 65m/분 = 1067초, + 240 + 780(역2→역4) + 150
        val (noteId) = note()

        // when
        val cell = timetableService.compute(noteId).cells.single()

        // then — 참고용 역은 카카오를 부르지 않는다(도보 호출은 핀·목적지 2번뿐)
        assertThat(cell.alternatives.map { it.stationId }).containsExactly(S2, S3, S4)
        assertThat(cell.alternatives.first().seconds).isEqualTo(2237)
        assertThat(cell.alternatives.map { it.faster }).containsOnly(false)
        verify(exactly = 2) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `가장 가까운 역까지 오래 걸리면 참고용 역이 더 빠르다고 표시한다`() {
        // given — 핀 → 역1 도보가 3,000초 (철길 등으로 돌아간다)
        val (noteId) = note()
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } returns 3000

        // when
        val cell = timetableService.compute(noteId).cells.single()

        // then — 기본 경로는 그대로 역1 이다(4290초). 표시만 한다
        assertThat(cell.seconds).isEqualTo(4290)
        assertThat(cell.alternatives.map { it.faster }).containsOnly(true)
    }

    @Test
    fun `역이 1,2km 보다 멀면 그 역까지 대중교통으로 잰다`() {
        // given — 역1 남쪽 약 2.2km
        val (noteId) = note(pinLat = 37.480)
        every { transitClient.route(127.000, 37.480, 127.000, 37.500, null, null) } returns
            KakaoTransitRoute(10, 1500, 0, 2300, "버스", "https://map.kakao.com/link/by/traffic/x", "BUS")

        // when
        val timetable = timetableService.compute(noteId)

        // then — 600 + 120 + 900 + 120 + 150
        assertThat(timetable.pins.single().access.method).isEqualTo(HomeAccessMethod.TRANSIT)
        assertThat(timetable.cells.single().seconds).isEqualTo(1890)
        assertThat(usageCount("TRANSIT")).isEqualTo(1)
        assertThat(usageCount(HomeTimetableService.API_KIND_WALK)).isEqualTo(1)
    }

    @Test
    fun `일일 상한에 닿으면 카카오를 부르지 않고 직선 공식으로 추정한다`() {
        // given
        val (noteId) = note()
        jdbcClient.sql("INSERT INTO home_api_usage (usage_date, api_kind, call_count) VALUES (:date, 'WALK', 1000)")
            .param("date", today)
            .update()

        // when
        val timetable = timetableService.compute(noteId)

        // then — 111m × 1.3 ÷ 65m/분 = 133초씩: 133 + 120 + 900 + 120 + 133
        assertThat(timetable.pins.single().access.method).isEqualTo(HomeAccessMethod.ESTIMATE)
        assertThat(timetable.destinations.single().access.method).isEqualTo(HomeAccessMethod.ESTIMATE)
        val cell = timetable.cells.single()
        assertThat(cell.seconds).isEqualTo(1406)
        assertThat(cell.estimated).isTrue()
        verify(exactly = 0) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `카카오가 그 점만 거절하면(4xx) 그 점만 추정으로 바뀐다`() {
        // given
        val (noteId) = note()
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } throws KakaoApiException(400, "HTTP 400")

        // when
        val timetable = timetableService.compute(noteId)

        // then — 목적지 쪽은 실측 그대로다
        assertThat(timetable.pins.single().access.method).isEqualTo(HomeAccessMethod.ESTIMATE)
        assertThat(timetable.destinations.single().access.method).isEqualTo(HomeAccessMethod.WALK)
        assertThat(timetable.cells.single().estimated).isTrue()
    }

    @Test
    fun `카카오가 막히면(429·5xx·timeout) 남은 점은 부르지 않고 추정한다`() {
        listOf(429, 503, null).forEach { status ->
            // given
            fixtures.clean()
            val (noteId) = note()
            every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } throws
                KakaoApiException(status, "HTTP $status")

            // when
            val timetable = timetableService.compute(noteId)

            // then — 목적지 쪽은 부르지 않아 사용량도 1건이다
            assertThat(timetable.pins.single().access.method).isEqualTo(HomeAccessMethod.ESTIMATE)
            assertThat(timetable.destinations.single().access.method).isEqualTo(HomeAccessMethod.ESTIMATE)
            verify(exactly = 0) { walkClient.walkSeconds(127.020, 37.510, 127.020, 37.511) }
            assertThat(usageCount(HomeTimetableService.API_KIND_WALK)).isEqualTo(1)
        }
    }

    @Test
    fun `참고용 역은 분으로 반올림해 더 빠를 때만 표시한다`() {
        // given — 기본 950 + 120 + 900 + 120 + 150 = 2240초(37분), 참고용 역2 2237초(37분)
        val (noteId) = note()
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } returns 950

        // when
        val cell = timetableService.compute(noteId).cells.single()

        // then
        assertThat(cell.seconds).isEqualTo(2240)
        assertThat(cell.alternatives.first().seconds).isEqualTo(2237)
        assertThat(cell.alternatives.first().faster).isFalse()
    }

    @Test
    fun `카카오는 핀 수 + 켜진 목적지 수만큼 부르고 꺼진 목적지는 뺀다`() {
        // given — 핀 2 · 켜진 목적지 2 · 꺼진 목적지 1
        val (noteId) = note()
        fixtures.insertCandidate(noteId, name = "두 번째 핀", lat = 37.499, lng = 127.000)
        fixtures.insertDestination(noteId, name = "두 번째 목적지", lat = 37.511, lng = 127.020)
        fixtures.insertDestination(noteId, name = "꺼짐", enabled = false, lat = 37.511, lng = 127.020)

        // when
        val timetable = timetableService.compute(noteId)

        // then
        assertThat(timetable.cells).hasSize(4)
        verify(exactly = 4) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `POST timetable 은 분 단위로 돌려주고 없는 노트는 404 다`() {
        // given — JWT 검증은 실제 시계를 본다
        clock.flow()
        val (noteId, candidateId) = note()
        val bearer = "Bearer ${jwtService.create("admin@test.com", true)}"

        // when / then — 1490초 → 25분, 역→역 900초 → 15분
        mockMvc.post("/api/home/notes/$noteId/timetable") { header("Authorization", bearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.pins[0].candidate_id") { value(candidateId) }
            jsonPath("$.data.pins[0].access.station.name") { value("역1") }
            jsonPath("$.data.pins[0].access.method") { value("WALK") }
            jsonPath("$.data.pins[0].alternatives.length()") { value(3) }
            jsonPath("$.data.destinations[0].access.station.name") { value("역4") }
            jsonPath("$.data.cells[0].minutes") { value(25) }
            jsonPath("$.data.cells[0].subway_minutes") { value(15) }
            jsonPath("$.data.cells[0].transfers") { value(1) }
            jsonPath("$.data.cells[0].estimated") { value(false) }
            jsonPath("$.data.cells[0].alternatives[0].station_id") { value(S2) }
        }
        mockMvc.post("/api/home/notes/999999/timetable") { header("Authorization", bearer) }.andExpect {
            status { isNotFound() }
        }
    }

    @Test
    fun `같은 역을 쓰는 핀과 목적지는 지하철을 타지 않아 승강장 시간을 넣지 않는다`() {
        // given — 목적지도 역1 근처
        val noteId = fixtures.insertNote()
        fixtures.insertCandidate(noteId, lat = 37.499, lng = 127.000)
        fixtures.insertDestination(noteId, lat = 37.501, lng = 127.000)
        every { walkClient.walkSeconds(127.000, 37.500, 127.000, 37.501) } returns 100

        // when
        val cell = timetableService.compute(noteId).cells.single()

        // then
        assertThat(cell.ride).isEqualTo(HomeSubwayRide(0, 0))
        assertThat(cell.seconds).isEqualTo(300)
    }
}
