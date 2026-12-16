package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.KakaoWalkClient
import com.scoophub.global.auth.JwtService
import com.scoophub.home.HomeSubwayFixture.S1
import com.scoophub.home.HomeSubwayFixture.S2
import com.scoophub.home.HomeSubwayFixture.S4
import com.scoophub.home.enums.HomeApiKindEnum
import com.scoophub.home.facade.HomeFacade
import com.scoophub.home.repository.HomeSubwayQueryRepository
import com.scoophub.home.service.HomeSubwayGraph
import com.scoophub.home.service.HomeTimetableService
import com.scoophub.home.vo.HomeAccess
import com.scoophub.home.vo.HomeAccessMethod
import com.scoophub.home.vo.HomeNearStation
import com.scoophub.home.vo.HomePoint
import com.scoophub.home.vo.HomePointAccess
import com.scoophub.home.vo.HomeSubwayNodeRow
import com.scoophub.home.vo.HomeSubwayStationRow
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
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import java.time.Instant
import java.time.LocalDate

/**
 * 핀 × 목적지 시간표 — 가장 가까운 역 접근(도보·대중교통·추정), 1.2km 안 후보 역 중 가장 빠른 조합, 역→역(배차 절반 대기), 호출 수.
 * 노선도는 [HomeSubwayFixture]. 핀은 역1 남쪽 약 111m, 목적지는 역4 북쪽 약 111m 에 둔다
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeTimetableTest @Autowired constructor(
    private val facade: HomeFacade,
    private val timetableService: HomeTimetableService,
    private val subwayQueryRepository: HomeSubwayQueryRepository,
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
    private val jdbcClient: JdbcClient,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var walkClient: KakaoWalkClient

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    /** 2026-12-15(화) 07:30 KST */
    private val today = LocalDate.of(2026, 12, 15)

    private val pin = HomePoint("핀", 37.499, 127.000)
    private val destination = HomePoint("목적지", 37.511, 127.020)

    @BeforeEach
    fun setUp() {
        jdbcClient.sql("DELETE FROM home_api_usage").update()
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

    private fun usageCount(kind: HomeApiKindEnum): Int? =
        jdbcClient.sql("SELECT call_count FROM home_api_usage WHERE usage_date = :date AND api_kind = :kind")
            .param("date", today)
            .param("kind", kind.name)
            .query(Int::class.java)
            .optional()
            .orElse(null)

    private fun single(pinPoint: HomePoint = pin, destinationPoint: HomePoint = destination) =
        facade.timetable(listOf(pinPoint), listOf(destinationPoint)).cells.single().single()

    @Test
    fun `칸은 핀 도보 + 승강장 + 역에서 역 + 승강장 + 목적지 도보다`() {
        // when
        val timetable = facade.timetable(listOf(pin), listOf(destination))

        // then — 200 + 120 + 900(역1→역4, 환승 1회) + 120 + 150 = 1490초
        val pinAccess = timetable.pins.single()
        assertThat(pinAccess.candidates.first().station.station.id).isEqualTo(S1)
        assertThat(pinAccess.candidates.first().method).isEqualTo(HomeAccessMethod.WALK)
        assertThat(timetable.destinations.single().candidates.first().station.station.id).isEqualTo(S4)
        val cell = timetable.cells.single().single()
        assertThat(cell.seconds).isEqualTo(1490)
        assertThat(cell.start.station.station.id).isEqualTo(S1)
        assertThat(cell.end.station.station.id).isEqualTo(S4)
        assertThat(cell.ride).extracting("seconds", "transfers").containsExactly(900, 1)
        assertThat(cell.estimated).isFalse()
        assertThat(usageCount(HomeApiKindEnum.WALK)).isEqualTo(2)
    }

    @Test
    fun `칸은 핀 행 × 목적지 열로 요청 순서를 지킨다`() {
        // given — 두 번째 핀은 역1 → 역1 도보가 500초
        val slowPin = HomePoint("두 번째 핀", 37.499, 127.0001)
        every { walkClient.walkSeconds(127.0001, 37.499, 127.000, 37.500) } returns 500
        val nearDestination = HomePoint("역1 근처", 37.501, 127.000)
        every { walkClient.walkSeconds(127.000, 37.500, 127.000, 37.501) } returns 100

        // when
        val timetable = facade.timetable(listOf(pin, slowPin), listOf(destination, nearDestination))

        // then
        assertThat(timetable.cells).hasSize(2)
        assertThat(timetable.cells.map { row -> row.size }).containsExactly(2, 2)
        assertThat(timetable.cells[0][0].seconds).isEqualTo(1490)
        assertThat(timetable.cells[1][0].seconds).isEqualTo(1790)
        assertThat(timetable.pins.map { it.point.name }).containsExactly("핀", "두 번째 핀")
        assertThat(timetable.destinations.map { it.point.name }).containsExactly("목적지", "역1 근처")
    }

    @Test
    fun `1,2km 안의 다른 역도 후보로 두되 카카오는 부르지 않고 공식으로 추정한다`() {
        // when
        val timetable = facade.timetable(listOf(pin), listOf(destination))

        // then — 핀: 역1(111m, 카카오) + 역2(889m, 889.2m × 1.3 ÷ 65m/분 = 1067초). 역3(1.8km)은 빠진다.
        // 목적지: 역4 만 (역3 은 1.22km)
        val candidates = timetable.pins.single().candidates
        assertThat(candidates.map { it.station.station.id }).containsExactly(S1, S2)
        assertThat(candidates.map { it.method }).containsExactly(HomeAccessMethod.WALK, HomeAccessMethod.ESTIMATE)
        assertThat(candidates.last().seconds).isEqualTo(1067)
        assertThat(timetable.destinations.single().candidates.map { it.station.station.id }).containsExactly(S4)
        verify(exactly = 2) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `칸은 양 끝 후보 역 조합 중 가장 빠른 것을 쓰고, 추정 접근을 썼으면 추정이다`() {
        // given — 핀 → 역1 도보가 3,000초 (철길 등으로 돌아간다): 역1 경로 4290초
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } returns 3000

        // when
        val cell = single()

        // then — 역2 경로: 1067 + 120 + 780(역2→역4) + 120 + 150 = 2237초
        assertThat(cell.seconds).isEqualTo(2237)
        assertThat(cell.start.station.station.id).isEqualTo(S2)
        assertThat(cell.estimated).isTrue()
    }

    @Test
    fun `경로가 기본값 환승 구간을 쓰면 접근을 잰 칸도 추정이다`() {
        // given — 역3 A선 ↔ B선 환승이 기본값이다. 접근은 둘 다 카카오로 잰 값
        val fallbackGraph = HomeSubwayGraph(
            HomeSubwayFixture.stations,
            HomeSubwayFixture.nodes,
            HomeSubwayFixture.edges.map { if (it.transfer) it.copy(isFallback = true) else it },
        )
        val start = HomeAccess(HomeNearStation(HomeSubwayFixture.stations.first(), 111.0), 200, HomeAccessMethod.WALK)
        val end = HomeAccess(HomeNearStation(HomeSubwayFixture.stations.last(), 111.0), 150, HomeAccessMethod.WALK)
        val pins = listOf(HomePointAccess(pin, listOf(start)))
        val destinations = listOf(HomePointAccess(destination, listOf(end)))

        // when — 역1 → 역4 는 역3에서 환승한다
        val estimated = timetableService.timetable(fallbackGraph, pins, destinations).cells.single().single()
        val measured = timetableService.timetable(HomeSubwayFixture.graph(), pins, destinations).cells.single().single()

        // then
        assertThat(estimated.start.method).isEqualTo(HomeAccessMethod.WALK)
        assertThat(estimated.end.method).isEqualTo(HomeAccessMethod.WALK)
        assertThat(estimated.ride!!.transfers).isEqualTo(1)
        assertThat(estimated.ride!!.fallbackTransfer).isTrue()
        assertThat(estimated.estimated).isTrue()
        assertThat(measured.ride!!.fallbackTransfer).isFalse()
        assertThat(measured.estimated).isFalse()
    }

    @Test
    fun `구간의 기본값 표시는 subway_edges 의 is_fallback 을 그대로 읽는다`() {
        // given — 역3 A선 → B선 환승만 기본값이다. 다른 시험이 그래프를 캐시할 수 있어 끝내기 전에 되돌린다
        val update = "UPDATE subway_edges SET is_fallback = :fallback WHERE from_node_id = 3 AND to_node_id = 4"
        try {
            jdbcClient.sql(update).param("fallback", true).update()

            // when
            val edges = subwayQueryRepository.findEdges()

            // then
            assertThat(edges.single { it.fromNodeId == 3L && it.toNodeId == 4L }.isFallback).isTrue()
            assertThat(edges.single { it.fromNodeId == 4L && it.toNodeId == 3L }.isFallback).isFalse()
            assertThat(edges.filterNot { it.transfer }).noneMatch { it.isFallback }
        } finally {
            jdbcClient.sql(update).param("fallback", false).update()
        }
    }

    @Test
    fun `가장 가까운 역이 지하철로 이어지지 않으면 이어지는 후보 역을 쓰고, 모두 안 이어지면 빈 칸이다`() {
        // given — 핀의 가장 가까운 역5 는 섬이다. 다음 후보는 역1
        val island = HomeSubwayStationRow(9005, "역5", 37.499, 127.000)
        val graph = HomeSubwayGraph(
            HomeSubwayFixture.stations + island,
            HomeSubwayFixture.nodes + HomeSubwayNodeRow(6, island.id, "C선", 300),
            HomeSubwayFixture.edges,
        )
        val islandAccess = HomeAccess(HomeNearStation(island, 0.0), 0, HomeAccessMethod.WALK)
        val station1Access =
            HomeAccess(HomeNearStation(HomeSubwayFixture.stations.first(), 111.0), 133, HomeAccessMethod.ESTIMATE)
        val end = HomePointAccess(
            destination,
            listOf(HomeAccess(HomeNearStation(HomeSubwayFixture.stations.last(), 111.0), 150, HomeAccessMethod.WALK)),
        )

        // when
        val reached = timetableService.timetable(
            graph,
            listOf(HomePointAccess(pin, listOf(islandAccess, station1Access))),
            listOf(end),
        )
            .cells.single().single()
        val island1 = timetableService.timetable(graph, listOf(HomePointAccess(pin, listOf(islandAccess))), listOf(end))
            .cells.single().single()

        // then — 133 + 120 + 900 + 120 + 150
        assertThat(reached.seconds).isEqualTo(1423)
        assertThat(reached.start.station.station.id).isEqualTo(S1)
        assertThat(island1.seconds).isNull()
        assertThat(island1.ride).isNull()
        assertThat(island1.start.station.station.id).isEqualTo(island.id)
    }

    @Test
    fun `역이 1,2km 보다 멀면 그 역까지 대중교통으로 잰다`() {
        // given — 역1 남쪽 약 2.2km
        every { transitClient.minutes(127.000, 37.480, 127.000, 37.500) } returns 10

        // when
        val timetable = facade.timetable(listOf(HomePoint("먼 핀", 37.480, 127.000)), listOf(destination))

        // then — 600 + 120 + 900 + 120 + 150
        assertThat(timetable.pins.single().candidates.first().method).isEqualTo(HomeAccessMethod.TRANSIT)
        assertThat(timetable.cells.single().single().seconds).isEqualTo(1890)
        assertThat(usageCount(HomeApiKindEnum.TRANSIT)).isEqualTo(1)
        assertThat(usageCount(HomeApiKindEnum.WALK)).isEqualTo(1)
    }

    @Test
    fun `일일 상한에 닿으면 카카오를 부르지 않고 직선 공식으로 추정한다`() {
        // given
        jdbcClient.sql("INSERT INTO home_api_usage (usage_date, api_kind, call_count) VALUES (:date, 'WALK', 1000)")
            .param("date", today)
            .update()

        // when
        val timetable = facade.timetable(listOf(pin), listOf(destination))

        // then — 111m × 1.3 ÷ 65m/분 = 133초씩: 133 + 120 + 900 + 120 + 133
        assertThat(timetable.pins.single().candidates.first().method).isEqualTo(HomeAccessMethod.ESTIMATE)
        assertThat(timetable.destinations.single().candidates.first().method).isEqualTo(HomeAccessMethod.ESTIMATE)
        val cell = timetable.cells.single().single()
        assertThat(cell.seconds).isEqualTo(1406)
        assertThat(cell.estimated).isTrue()
        verify(exactly = 0) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `카카오가 그 점만 거절하거나(4xx) 경로를 못 찾으면 그 점만 추정으로 바뀐다`() {
        listOf(KakaoApiException(400, "HTTP 400"), KakaoRouteNotFoundException("도보 경로 없음")).forEach { failure ->
            // given
            every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } throws failure

            // when
            val timetable = facade.timetable(listOf(pin), listOf(destination))

            // then — 목적지 쪽은 실측 그대로다
            assertThat(timetable.pins.single().candidates.first().method).isEqualTo(HomeAccessMethod.ESTIMATE)
            assertThat(timetable.destinations.single().candidates.first().method).isEqualTo(HomeAccessMethod.WALK)
            assertThat(timetable.cells.single().single().estimated).isTrue()
        }
    }

    @Test
    fun `카카오가 막히면(429·5xx·timeout) 남은 점은 부르지 않고 추정한다`() {
        listOf(429, 503, null).forEach { status ->
            // given
            jdbcClient.sql("DELETE FROM home_api_usage").update()
            every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } throws
                KakaoApiException(status, "HTTP $status")

            // when
            val timetable = facade.timetable(listOf(pin), listOf(destination))

            // then — 목적지 쪽은 부르지 않아 사용량도 1건이다
            assertThat(timetable.pins.single().candidates.first().method).isEqualTo(HomeAccessMethod.ESTIMATE)
            assertThat(timetable.destinations.single().candidates.first().method).isEqualTo(HomeAccessMethod.ESTIMATE)
            verify(exactly = 0) { walkClient.walkSeconds(127.020, 37.510, 127.020, 37.511) }
            assertThat(usageCount(HomeApiKindEnum.WALK)).isEqualTo(1)
        }
    }

    @Test
    fun `카카오는 핀 수 + 목적지 수만큼 부른다`() {
        // when — 핀 2 · 목적지 2
        val timetable = facade.timetable(listOf(pin, pin), listOf(destination, destination))

        // then
        assertThat(timetable.cells.flatten()).hasSize(4)
        verify(exactly = 4) { walkClient.walkSeconds(any(), any(), any(), any()) }
    }

    @Test
    fun `같은 역을 쓰는 핀과 목적지는 역을 거친 도보와 점끼리 직선 추정 중 작은 값을 쓴다`() {
        // given — 목적지도 역1 근처. 점끼리 222m × 1.3 ÷ 65m/분 = 267초
        val nearDestination = HomePoint("역1 근처", 37.501, 127.000)
        every { walkClient.walkSeconds(127.000, 37.500, 127.000, 37.501) } returns 100

        // when — 역을 거치면 200 + 100 = 300초 (승강장 없음)
        val cell = single(destinationPoint = nearDestination)

        // then — 직선 추정이 더 작아 그 값을 쓰고 추정으로 표시한다
        assertThat(cell.ride).extracting("seconds", "transfers").containsExactly(0, 0)
        assertThat(cell.seconds).isEqualTo(267)
        assertThat(cell.estimated).isTrue()

        // given — 역을 거치는 도보가 더 빠르면(50 + 100) 그 값을 그대로 쓴다
        every { walkClient.walkSeconds(127.000, 37.499, 127.000, 37.500) } returns 50

        // when
        val walked = single(destinationPoint = nearDestination)

        // then
        assertThat(walked.seconds).isEqualTo(150)
        assertThat(walked.estimated).isFalse()
    }

    @Test
    fun `POST timetable 은 분 단위로, 칸은 핀 행 × 목적지 열 배열로 돌려준다`() {
        // given — JWT 검증은 실제 시계를 본다
        clock.flow()
        val bearer = "Bearer ${jwtService.create("admin@test.com", true)}"

        // when / then — 1490초 → 25분, 역→역 900초 → 15분
        mockMvc.post("/api/home/timetable") {
            header("Authorization", bearer)
            contentType = MediaType.APPLICATION_JSON
            content = """
                {"pins": [{"name": "핀", "lat": 37.499, "lng": 127.000}],
                 "destinations": [{"name": "목적지", "lat": 37.511, "lng": 127.020}]}
            """
        }.andExpect {
            status { isOk() }
            jsonPath("$.data.pins[0].candidates[0].station.name") { value("역1") }
            jsonPath("$.data.pins[0].candidates[0].station.distance_m") { value(111) }
            jsonPath("$.data.pins[0].candidates[0].method") { value("WALK") }
            jsonPath("$.data.pins[0].candidates[1].method") { value("ESTIMATE") }
            jsonPath("$.data.destinations[0].candidates[0].station.name") { value("역4") }
            jsonPath("$.data.cells[0][0].minutes") { value(25) }
            jsonPath("$.data.cells[0][0].subway_minutes") { value(15) }
            jsonPath("$.data.cells[0][0].transfers") { value(1) }
            jsonPath("$.data.cells[0][0].estimated") { value(false) }
            jsonPath("$.data.cells[0][0].start.station.name") { value("역1") }
            jsonPath("$.data.cells[0][0].start.minutes") { value(3) }
            jsonPath("$.data.cells[0][0].end.station.name") { value("역4") }
            jsonPath("$.data.cells[0][0].legs.length()") { value(2) }
        }
    }
}
