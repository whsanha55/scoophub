package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.home.repository.HomeApiUsageCommandRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_CAR
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_TRANSIT
import com.scoophub.home.service.HomeHolidayCalendar
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.vo.HomeMeasureResult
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
import org.springframework.core.io.DefaultResourceLoader
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/**
 * 구간 측정 — 대중교통 표본 저장·덮어쓰기, 일일 상한, 실패 이유, 자차 예측(5 평일·2회 호출·중앙값).
 * 기대값(중앙값·유류비)은 python statistics.median 과 Decimal HALF_UP 으로 계산했다
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeLegMeasureServiceTest @Autowired constructor(
    private val measureService: HomeLegMeasureService,
    private val usageRepository: HomeApiUsageCommandRepository,
    private val jdbcClient: JdbcClient,
    transactionTemplate: TransactionTemplate,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var localClient: KakaoLocalClient

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    @MockkBean
    private lateinit var naviClient: KakaoNaviClient

    /** 달력 목은 기본적으로 실제 목록(holidays.yml)을 그대로 읽는다 — 7일 안에 평일이 없는 날을 만드는 시험에서만 바꾼다 */
    @MockkBean
    private lateinit var holidays: HomeHolidayCalendar

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)
    private val realHolidays = HomeHolidayCalendar(DefaultResourceLoader())

    /** 2026-12-15(화) 07:30 KST — 출근 슬롯의 평일 아침 */
    private val fixedNow: Instant = Instant.parse("2026-12-14T22:30:00Z")
    private val today: LocalDate = LocalDate.of(2026, 12, 15)

    private val departures = mutableListOf<LocalDateTime>()

    /** 자차 예측 첫 호출(도착 60분 전 출발)의 답 — 두 번째 출발 시각(도착 − 소요 시간)을 정하는 데만 쓴다 */
    private val firstPass =
        KakaoCarPrediction(minutes = 30, distanceM = 15000, tollWon = 0, summary = "15.0km, 유료도로 없음")

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        clock.fix(fixedNow)
        departures.clear()
        every { naviClient.predict(any(), any(), any(), any(), capture(departures)) } returns firstPass
        every { holidays.isHoliday(any()) } answers { realHolidays.isHoliday(firstArg()) }
    }

    @AfterEach
    fun tearDown() {
        clock.flow()
    }

    private data class SampleRow(
        val candidateId: Long,
        val destinationId: Long,
        val mode: String,
        val slot: String,
        val measuredDate: LocalDate,
        val minutes: Int,
        val fareWon: Int?,
        val distanceM: Int?,
        val transfers: Int?,
        val summary: String,
        val landingUrl: String,
        val provider: String,
        val measuredAt: Instant,
    )

    private fun samples(): List<SampleRow> = jdbcClient.sql(
        """
        SELECT candidate_id, destination_id, mode, slot, measured_date, minutes, fare_won, distance_m,
               transfers, summary, landing_url, provider, measured_at
        FROM home_leg_sample
        ORDER BY id
        """,
    )
        .query { rs, _ ->
            SampleRow(
                candidateId = rs.getLong("candidate_id"),
                destinationId = rs.getLong("destination_id"),
                mode = rs.getString("mode"),
                slot = rs.getString("slot"),
                measuredDate = rs.getDate("measured_date").toLocalDate(),
                minutes = rs.getInt("minutes"),
                fareWon = rs.getObject("fare_won") as Int?,
                distanceM = rs.getObject("distance_m") as Int?,
                transfers = rs.getObject("transfers") as Int?,
                summary = rs.getString("summary"),
                landingUrl = rs.getString("landing_url"),
                provider = rs.getString("provider"),
                measuredAt = rs.getTimestamp("measured_at").toInstant(),
            )
        }
        .list()

    private fun usageCount(kind: String, date: LocalDate = today): Int? =
        jdbcClient.sql("SELECT call_count FROM home_api_usage WHERE usage_date = :date AND api_kind = :kind")
            .param("date", date)
            .param("kind", kind)
            .query(Int::class.java)
            .optional()
            .orElse(null)

    private fun setUsageCount(kind: String, count: Int) {
        jdbcClient.sql(
            """
            INSERT INTO home_api_usage (usage_date, api_kind, call_count) VALUES (:date, :kind, :count)
            ON CONFLICT (usage_date, api_kind) DO UPDATE SET call_count = EXCLUDED.call_count
            """,
        )
            .param("date", today)
            .param("kind", kind)
            .param("count", count)
            .update()
    }

    /** 노트(연 적 있음) · 후보지 1개(장소 이름 있음) · 목적지 1개(장소 이름 있음) */
    private data class PlacedLeg(val noteId: Long, val candidateId: Long, val destinationId: Long)

    private fun placeLeg(destinationMode: String = MODE_TRANSIT): PlacedLeg {
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        return PlacedLeg(
            noteId = noteId,
            candidateId = fixtures.insertCandidate(noteId, name = "판교 백현동 아파트", placeName = "백현동 힐스테이트"),
            destinationId = fixtures.insertDestination(
                noteId,
                name = "회사",
                placeName = "판교테크노밸리",
                mode = destinationMode,
            ),
        )
    }

    private fun routeOf(minutes: Int = 22, fareWon: Int? = 1250, transfers: Int? = 1, distanceM: Int? = 12300) =
        KakaoTransitRoute(
            minutes = minutes,
            fareWon = fareWon,
            transfers = transfers,
            distanceM = distanceM,
            summary = "버스 1회(도보 4분)",
            landingUrl = "https://map.kakao.com/link/by/traffic/sample",
            routeType = "BUS",
        )

    private fun stubRoute(minutes: Int = 22, fareWon: Int? = 1250, transfers: Int? = 1, distanceM: Int? = 12300) {
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } returns
            routeOf(minutes = minutes, fareWon = fareWon, transfers = transfers, distanceM = distanceM)
    }

    private fun carDestination(noteId: Long, name: String = "회사"): Long =
        fixtures.insertDestination(noteId, name = name, mode = MODE_CAR)

    private fun prediction(minutes: Int, distanceM: Int, tollWon: Int) = KakaoCarPrediction(
        minutes = minutes,
        distanceM = distanceM,
        tollWon = tollWon,
        summary = "${distanceM / 1000.0}km, ${if (tollWon > 0) "유료도로 포함" else "유료도로 없음"}",
    )

    /** 평일 5일의 두 번째 호출 답 — 분 [24, 26, 25, 23, 27] */
    private val keptFive = listOf(
        prediction(24, 15400, 0),
        prediction(26, 16200, 1000),
        prediction(25, 15800, 0),
        prediction(23, 15000, 500),
        prediction(27, 16600, 1000),
    )

    private fun stubFiveWeekdays(kept: List<KakaoCarPrediction>) {
        every { naviClient.predict(any(), any(), any(), any(), capture(departures)) } returnsMany
            kept.flatMap { listOf(firstPass, it) }
    }

    // ── 대중교통 ──────────────────────────────────────────────────────────

    private val transitCap = HomeLegMeasureService.dailyCallCap(MODE_TRANSIT)
    private val carCap = HomeLegMeasureService.dailyCallCap(MODE_CAR)

    @Test
    fun `지금 측정은 후보지를 출발지·목적지를 도착지로 넣어 NOW 표본을 클라이언트 값 그대로 저장한다`() {
        // given
        val leg = placeLeg()
        val startLng = mutableListOf<Double>()
        val startLat = mutableListOf<Double>()
        val endLng = mutableListOf<Double>()
        val endLat = mutableListOf<Double>()
        val startName = mutableListOf<String>()
        val endName = mutableListOf<String>()
        every {
            transitClient.route(
                capture(startLng),
                capture(startLat),
                capture(endLng),
                capture(endLat),
                capture(startName),
                capture(endName),
            )
        } returns routeOf()

        // when
        val report = measureService.measureNow(leg.noteId)

        // then — 좌표는 WGS84 그대로, 이름은 장소 검색에서 고른 이름을 넘긴다
        assertThat(startLng).containsExactly(127.1082)
        assertThat(startLat).containsExactly(37.4012)
        assertThat(endLng).containsExactly(127.1116)
        assertThat(endLat).containsExactly(37.3948)
        assertThat(startName).containsExactly("백현동 힐스테이트")
        assertThat(endName).containsExactly("판교테크노밸리")
        assertThat(report.requested).isEqualTo(1)
        assertThat(report.succeeded).isEqualTo(1)
        assertThat(report.failed).isEmpty()
        assertThat(samples()).containsExactly(
            SampleRow(
                candidateId = leg.candidateId,
                destinationId = leg.destinationId,
                mode = MODE_TRANSIT,
                slot = "NOW",
                measuredDate = today,
                minutes = 22,
                fareWon = 1250,
                distanceM = 12300,
                transfers = 1,
                summary = "버스 1회(도보 4분)",
                landingUrl = "https://map.kakao.com/link/by/traffic/sample",
                provider = "kakao",
                measuredAt = fixedNow,
            ),
        )
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(1)
        assertThat(usageCount(MODE_CAR)).isNull()
    }

    @Test
    fun `장소 이름이 없는 후보지·목적지는 사용자가 지은 이름을 카카오에 넘긴다`() {
        // given — 장소 없이 이름만 넣은 후보지·목적지
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        fixtures.insertCandidate(noteId, name = "판교 동네")
        fixtures.insertDestination(noteId, name = "회사")
        val startName = mutableListOf<String>()
        val endName = mutableListOf<String>()
        every { transitClient.route(any(), any(), any(), any(), capture(startName), capture(endName)) } returns
            routeOf()

        // when
        measureService.measureNow(noteId)

        // then
        assertThat(startName).containsExactly("판교 동네")
        assertThat(endName).containsExactly("회사")
    }

    @Test
    fun `같은 날 다시 측정하면 같은 구간·슬롯·날짜의 표본을 덮어쓴다`() {
        // given
        val leg = placeLeg()
        stubRoute(minutes = 22)
        measureService.measureNow(leg.noteId)

        // when — 10분 뒤 다른 값으로 다시 잰다
        val later = fixedNow.plus(Duration.ofMinutes(10))
        clock.fix(later)
        stubRoute(minutes = 27, fareWon = 1500, transfers = 2, distanceM = 14000)
        measureService.measureNow(leg.noteId)

        // then — 행은 하나고 값은 나중 것, 호출 수는 2
        val rows = samples()
        assertThat(rows).hasSize(1)
        assertThat(rows[0].minutes).isEqualTo(27)
        assertThat(rows[0].fareWon).isEqualTo(1500)
        assertThat(rows[0].transfers).isEqualTo(2)
        assertThat(rows[0].distanceM).isEqualTo(14000)
        assertThat(rows[0].measuredAt).isEqualTo(later)
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(2)
    }

    @Test
    fun `지금 측정은 켜진 목적지와 이루는 대중교통 구간을 모두 잰다`() {
        // given — 후보지 2개 · 켜진 목적지 1개 · 꺼진 목적지 1개
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        val c1 = fixtures.insertCandidate(noteId, name = "A1")
        val c2 = fixtures.insertCandidate(noteId, name = "A2")
        val d1 = fixtures.insertDestination(noteId, name = "회사")
        fixtures.insertDestination(noteId, name = "꺼진 곳", enabled = false)
        stubRoute(minutes = 22)

        // when
        val report = measureService.measureNow(noteId)

        // then
        assertThat(report.requested).isEqualTo(2)
        assertThat(report.succeeded).isEqualTo(2)
        assertThat(samples().map { it.candidateId to it.destinationId }).containsExactly(c1 to d1, c2 to d1)
    }

    @Test
    fun `한 구간이 실패하면 그 구간만 실패로 남기고 다른 구간은 저장한다`() {
        // given — 첫 구간은 경로가 있고 둘째 구간은 경로가 없다
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        val c1 = fixtures.insertCandidate(noteId, name = "A1")
        val c2 = fixtures.insertCandidate(noteId, name = "A2")
        val destinationId = fixtures.insertDestination(noteId, name = "회사")
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } returns routeOf() andThenThrows
            KakaoRouteNotFoundException("대중교통 경로 없음")

        // when
        val report = measureService.measureNow(noteId)

        // then
        assertThat(report.requested).isEqualTo(2)
        assertThat(report.succeeded).isEqualTo(1)
        assertThat(report.failed).containsExactly(HomeMeasureResult.Failure(c2, destinationId, "경로 없음"))
        assertThat(samples().map { it.candidateId }).containsExactly(c1)
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(2)
    }

    @Test
    fun `HTTP 오류·호출 실패·경로 없음은 응답 본문과 요청 주소를 빼고 종류·상태 코드로만 적는다`() {
        // given
        val leg = placeLeg()
        val requestUrl = "https://dapi.kakao.com/v2/routing/publictraffic?start_x=127.1082&start_y=37.4012"
        val reasons = mutableListOf<String>()

        // when
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } throws
            KakaoApiException(429, "HTTP 429 $requestUrl")
        reasons += measureService.measureNow(leg.noteId).failed.single().reason

        every { transitClient.route(any(), any(), any(), any(), any(), any()) } throws
            KakaoApiException(null, "요청 실패(TimeoutException)")
        reasons += measureService.measureNow(leg.noteId).failed.single().reason

        every { transitClient.route(any(), any(), any(), any(), any(), any()) } throws
            KakaoRouteNotFoundException("대중교통 경로 없음")
        reasons += measureService.measureNow(leg.noteId).failed.single().reason

        // then — 카카오 예외가 아닌 뜻밖의 오류는 실패 결과로 감싸지 않고 번진다 (HomeLegMeasureServiceFailureTest)
        assertThat(reasons).containsExactly("HTTP 429", "호출 실패", "경로 없음")
        assertThat(reasons.joinToString()).doesNotContain("127.1082", "http", "37.4012", "TimeoutException", "대중교통")
        assertThat(samples()).isEmpty()
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(3)
    }

    @Test
    fun `출근 슬롯 측정은 최근 14일 안에 연 노트의 켜진 대중교통 목적지 구간만 잰다`() {
        // given
        val activeNote = fixtures.insertNote(title = "최근에 연 노트", lastOpenedAt = fixedNow.minus(Duration.ofHours(1)))
        val c1 = fixtures.insertCandidate(activeNote, name = "A1")
        val d1 = fixtures.insertDestination(activeNote, name = "회사")
        fixtures.insertDestination(activeNote, name = "도착이 슬롯과 같은 곳", arriveTime = LocalTime.of(7, 30))
        fixtures.insertDestination(activeNote, name = "자차", mode = MODE_CAR)
        fixtures.insertDestination(activeNote, name = "꺼진 곳", enabled = false)
        val staleNote = fixtures.insertNote(title = "15일 전에 연 노트", lastOpenedAt = fixedNow.minus(Duration.ofDays(15)))
        fixtures.insertCandidate(staleNote, name = "오래된 A1")
        fixtures.insertDestination(staleNote, name = "오래된 회사")
        val neverOpenedNote = fixtures.insertNote(title = "연 적 없는 노트")
        fixtures.insertCandidate(neverOpenedNote, name = "안 연 A1")
        fixtures.insertDestination(neverOpenedNote, name = "안 연 회사")
        stubRoute(minutes = 22)

        // when
        val report = measureService.measureCommuteSlot("0730")

        // then — 도착 시각이 슬롯보다 빠르거나 같은 구간·자차·꺼진 목적지·오래되거나 안 연 노트는 재지 않는다
        assertThat(report.slot).isEqualTo("0730")
        assertThat(report.legCount).isEqualTo(1)
        assertThat(report.succeeded).isEqualTo(1)
        assertThat(report.failed).isEmpty()
        assertThat(report.capReached).isFalse()
        assertThat(
            samples().map {
                Triple(it.candidateId, it.destinationId, it.slot)
            },
        ).containsExactly(Triple(c1, d1, "0730"))
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `14일 전에 연 노트까지가 측정 대상이고 그보다 1초라도 전이면 아니다`() {
        // given
        val justInside = fixtures.insertNote(title = "정확히 14일 전", lastOpenedAt = fixedNow.minus(Duration.ofDays(14)))
        val insideDestination = fixtures.insertDestination(justInside, name = "회사")
        fixtures.insertCandidate(justInside, name = "A1")
        val justOutside = fixtures.insertNote(
            title = "14일 1초 전",
            lastOpenedAt = fixedNow.minus(Duration.ofDays(14)).minusSeconds(1),
        )
        fixtures.insertCandidate(justOutside, name = "B1")
        fixtures.insertDestination(justOutside, name = "회사")
        stubRoute(minutes = 22)

        // when
        val report = measureService.measureCommuteSlot("0800")

        // then
        assertThat(report.legCount).isEqualTo(1)
        assertThat(samples().map { it.destinationId }).containsExactly(insideDestination)
    }

    @Test
    fun `도착 시각 8시 30분이면 7시 30분·8시 슬롯만 재고 8시 30분·9시 슬롯은 부르지 않는다`() {
        // given
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        fixtures.insertCandidate(noteId, name = "A1")
        fixtures.insertDestination(noteId, name = "회사", arriveTime = LocalTime.of(8, 30))
        stubRoute(minutes = 22)

        // when / then
        assertThat(measureService.measureCommuteSlot("0730").legCount).isEqualTo(1)
        assertThat(measureService.measureCommuteSlot("0800").legCount).isEqualTo(1)
        assertThat(measureService.measureCommuteSlot("0830").legCount).isZero()
        assertThat(measureService.measureCommuteSlot("0900").legCount).isZero()
        assertThat(samples().map { it.slot }).containsExactly("0730", "0800")
        verify(exactly = 2) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `같은 슬롯을 하루에 두 번 돌려도 구간·슬롯·날짜마다 표본은 하나다`() {
        // given
        val leg = placeLeg()
        stubRoute(minutes = 22)

        // when
        measureService.measureCommuteSlot("0730")
        measureService.measureCommuteSlot("0730")

        // then — 두 번째 실행이 같은 행을 덮어쓴다
        val rows = samples()
        assertThat(rows).hasSize(1)
        assertThat(rows[0].candidateId).isEqualTo(leg.candidateId)
        assertThat(rows[0].destinationId).isEqualTo(leg.destinationId)
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(2)
    }

    @Test
    fun `슬롯 측정 중에 한 구간이 일일 상한에 닿으면 멈추고 남은 구간은 재지 않는다`() {
        // given — 후보지 3개 · 대중교통을 상한 직전까지 이미 썼다
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        val c1 = fixtures.insertCandidate(noteId, name = "A1")
        val c2 = fixtures.insertCandidate(noteId, name = "A2")
        val c3 = fixtures.insertCandidate(noteId, name = "A3")
        val destinationId = fixtures.insertDestination(noteId, name = "회사")
        setUsageCount(MODE_TRANSIT, transitCap - 1)
        stubRoute(minutes = 22)

        // when
        val report = measureService.measureCommuteSlot("0730")

        // then — 첫 구간이 상한 번째 호출, 둘째 구간에서 상한에 닿아 멈춘다. 셋째 구간은 세지도 않는다
        assertThat(report.legCount).isEqualTo(3)
        assertThat(report.succeeded).isEqualTo(1)
        assertThat(report.failed).containsExactly(HomeMeasureResult.Failure(c2, destinationId, "일일 상한 도달"))
        assertThat(report.capReached).isTrue()
        assertThat(samples().map { it.candidateId }).containsExactly(c1)
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(c3).isNotNull
    }

    // ── 일일 상한 ─────────────────────────────────────────────────────────

    @Test
    fun `일일 상한에 닿으면 카카오를 부르지 않고 일일 상한 도달로 남긴다`() {
        // given — 오늘 대중교통을 상한만큼 이미 썼다
        val leg = placeLeg()
        setUsageCount(MODE_TRANSIT, transitCap)

        // when
        val report = measureService.measureNow(leg.noteId)

        // then
        assertThat(report.requested).isEqualTo(1)
        assertThat(report.succeeded).isZero()
        assertThat(
            report.failed,
        ).containsExactly(HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "일일 상한 도달"))
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(samples()).isEmpty()
    }

    @Test
    fun `상한 번째 호출은 허용되고 그다음부터는 막는다`() {
        // given
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        val c1 = fixtures.insertCandidate(noteId, name = "A1")
        val c2 = fixtures.insertCandidate(noteId, name = "A2")
        val destinationId = fixtures.insertDestination(noteId, name = "회사")
        setUsageCount(MODE_TRANSIT, transitCap - 1)
        stubRoute(minutes = 22)

        // when
        val report = measureService.measureNow(noteId)

        // then
        assertThat(report.succeeded).isEqualTo(1)
        assertThat(report.failed).containsExactly(HomeMeasureResult.Failure(c2, destinationId, "일일 상한 도달"))
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(samples()).hasSize(1)
        assertThat(samples()[0].candidateId).isEqualTo(c1)
    }

    @Test
    fun `대중교통과 자차의 상한은 따로 센다`() {
        // given
        val leg = placeLeg(destinationMode = MODE_CAR)
        setUsageCount(MODE_TRANSIT, transitCap)
        stubFiveWeekdays(keptFive)

        // when — 자차 예측은 대중교통 상한과 무관하다
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then
        assertThat(results.single()).isInstanceOf(HomeMeasureResult.Success::class.java)
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(transitCap)
        assertThat(usageCount(MODE_CAR)).isEqualTo(10)
    }

    @Test
    fun `상한 예약은 동시에 불러도 정확히 한 번씩만 오른다`() {
        // given — 8 스레드가 각 50번(모두 400번), 상한 안에서 예약한다
        val executor = Executors.newFixedThreadPool(8)

        // when
        val counts = executor.invokeAll(
            List(8) {
                Callable {
                    List(50) { usageRepository.reserve(today, MODE_TRANSIT, transitCap) }
                }
            },
        ).flatMap { it.get() }

        // then — 거절은 없고(상한 안) 돌아온 번호는 1..400(호출 횟수)이 하나씩 있다
        assertThat(counts).doesNotContainNull()
        val numbers = counts.filterNotNull()
        assertThat(numbers.distinct()).hasSize(400) // 호출 횟수 8 × 50
        assertThat(numbers.min()).isEqualTo(1)
        assertThat(numbers.max()).isEqualTo(400) // 호출 횟수
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(400) // 호출 횟수
        executor.shutdown()
    }

    @Test
    fun `상한에 닿은 뒤의 예약은 번호를 돌려주지 않고 call_count 도 더 오르지 않는다`() {
        // given — 상한 직전까지 썼다
        setUsageCount(MODE_TRANSIT, transitCap - 1)

        // when — 상한 번째는 허용되고(상한), 그다음은 거절된다(null)
        val allowed = usageRepository.reserve(today, MODE_TRANSIT, transitCap)
        val refused = List(5) { usageRepository.reserve(today, MODE_TRANSIT, transitCap) }

        // then — 거절된 호출은 세지 않는다
        assertThat(allowed).isEqualTo(transitCap)
        assertThat(refused).containsOnlyNulls()
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(transitCap)
    }

    @Test
    fun `상한은 카카오 무료 쿼터와 같다 — 대중교통 1000건·자차 5000건`() {
        // 자체 상한을 두지 않는다(소유자 결정, 2026-12-14) — 카카오 무료 쿼터가 곧 상한이다
        assertThat(HomeLegMeasureService.dailyCallCap(MODE_TRANSIT)).isEqualTo(1_000)
        assertThat(HomeLegMeasureService.dailyCallCap(MODE_CAR)).isEqualTo(5_000)
    }

    @Test
    fun `자차 상한에 닿으면 더 부르지 않고 일일 상한 도달로 남긴다`() {
        // given — 오늘 자차를 상한 10건 전까지 썼다(예측 한 번에 평일 5일 × 2회 = 10건이라 딱 한 번 더 가능하다)
        val leg = placeLeg(destinationMode = MODE_CAR)
        setUsageCount(MODE_CAR, carCap - 10)
        stubFiveWeekdays(keptFive)

        // when — 첫 예측은 10건을 다 쓰고(상한 도달), 그다음 예측은 한 번도 부르지 않는다
        val first = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId).single()
        val second = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId).single()

        // then — 거절된 호출은 세지 않는다
        assertThat(first).isInstanceOf(HomeMeasureResult.Success::class.java)
        assertThat(second).isEqualTo(HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "일일 상한 도달"))
        assertThat(usageCount(MODE_CAR)).isEqualTo(carCap)
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }


    // ── 자차 예측 ─────────────────────────────────────────────────────────

    @Test
    fun `자차 예측은 오늘 이후 평일 5일마다 두 번 부르고 두 번째 값의 중앙값을 PRED 표본 한 행으로 저장한다`() {
        // given — 오늘(12/15 화) 이후 평일: 12/16 수 · 12/17 목 · 12/18 금 · 12/21 월 · 12/22 화
        val leg = placeLeg(destinationMode = MODE_CAR)
        stubFiveWeekdays(keptFive)

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 첫 호출은 도착(08:30) 60분 전 07:30, 두 번째는 도착 − 첫 호출 소요(30분) = 08:00
        assertThat(departures).containsExactly(
            LocalDateTime.of(2026, 12, 16, 7, 30),
            LocalDateTime.of(2026, 12, 16, 8, 0),
            LocalDateTime.of(2026, 12, 17, 7, 30),
            LocalDateTime.of(2026, 12, 17, 8, 0),
            LocalDateTime.of(2026, 12, 18, 7, 30),
            LocalDateTime.of(2026, 12, 18, 8, 0),
            LocalDateTime.of(2026, 12, 21, 7, 30),
            LocalDateTime.of(2026, 12, 21, 8, 0),
            LocalDateTime.of(2026, 12, 22, 7, 30),
            LocalDateTime.of(2026, 12, 22, 8, 0),
        )
        assertThat(results.single()).isInstanceOf(HomeMeasureResult.Success::class.java)
        // 중앙값(홀수): 분 25 · 거리 15800 · 통행료 500. 유류비 round(15.8÷12×1750)=2304 → 2304+500=2804
        assertThat(samples()).containsExactly(
            SampleRow(
                candidateId = leg.candidateId,
                destinationId = leg.destinationId,
                mode = MODE_CAR,
                slot = "PRED",
                measuredDate = LocalDate.of(2026, 12, 16),
                minutes = 25,
                fareWon = 2804,
                distanceM = 15800,
                transfers = null,
                summary = "15.8km, 유료도로 없음 · 5일 예측 중앙값",
                landingUrl = "",
                provider = "kakao",
                measuredAt = fixedNow,
            ),
        )
        assertThat(usageCount(MODE_CAR)).isEqualTo(10)
        assertThat(usageCount(MODE_TRANSIT)).isNull()
    }

    @Test
    fun `하루가 실패하면 남은 날의 중앙값을 쓰고 며칠 것인지 적는다`() {
        // given — 첫째 날(12/16)의 두 번째 호출만 경로 없음 → 12/17·18·21·22 넷의 중앙값
        val leg = placeLeg(destinationMode = MODE_CAR)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns firstPass andThenThrows
            KakaoRouteNotFoundException("자동차 경로 없음") andThen
            firstPass andThen keptFive[1] andThen
            firstPass andThen keptFive[2] andThen
            firstPass andThen keptFive[3] andThen
            firstPass andThen keptFive[4]

        // when
        val result = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId).single()

        // then — 짝수: 분 (25+26)÷2=25.5→26, 거리 (15800+16200)÷2=16000, 통행료 (500+1000)÷2=750,
        // 유류비 round(16.0÷12×1750)=2333 → 2333+750=3083. 요약은 분 순 중앙값 구간(25분)의 것. 측정일은 첫 목표 평일
        assertThat(result).isInstanceOf(HomeMeasureResult.Success::class.java)
        val row = samples().single()
        assertThat(row.minutes).isEqualTo(26)
        assertThat(row.distanceM).isEqualTo(16000)
        assertThat(row.fareWon).isEqualTo(3083)
        assertThat(row.summary).isEqualTo("15.8km, 유료도로 없음 · 4일 예측 중앙값")
        assertThat(row.measuredDate).isEqualTo(LocalDate.of(2026, 12, 16))
        // 실패한 날도 두 번까지는 불렀다 (1일차 2회 + 4일 × 2회)
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `자차 예측은 공휴일을 건너뛴다 — 추석 연휴 다음의 평일 3일만 7일 안에 있다`() {
        // given — 2026-09-23(수) 10:00 KST. 9/24·25(추석 연휴)과 주말을 건너뛴다. 10/1 부터는 8일 뒤라 보지 않는다
        clock.fix(Instant.parse("2026-09-23T01:00:00Z"))
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        fixtures.insertCandidate(noteId, name = "A1")
        val destinationId = carDestination(noteId)
        every { naviClient.predict(any(), any(), any(), any(), capture(departures)) } returns prediction(24, 15400, 0)

        // when
        val results = measureService.refreshLegsOfDestination(noteId, destinationId)

        // then — 9/28 월 · 9/29 화 · 9/30 수. 5일 미만이어도 그 중앙값을 저장한다
        assertThat(departures.map { it.toLocalDate() }.distinct()).containsExactly(
            LocalDate.of(2026, 9, 28),
            LocalDate.of(2026, 9, 29),
            LocalDate.of(2026, 9, 30),
        )
        assertThat(results.single()).isInstanceOf(HomeMeasureResult.Success::class.java)
        assertThat(samples().single().summary).isEqualTo("15.4km, 유료도로 없음 · 3일 예측 중앙값")
        assertThat(samples().single().measuredDate).isEqualTo(LocalDate.of(2026, 9, 28))
        assertThat(usageCount(MODE_CAR, LocalDate.of(2026, 9, 23))).isEqualTo(6)
    }

    @Test
    fun `금요일에 돌리면 다음 주 평일 5일을 모아 10번 부른다`() {
        // given — 2027-01-08(금) 10:00 KST. 주말을 건너뛴 1/11~1/15 가 모두 7일 안에 있다
        clock.fix(Instant.parse("2027-01-08T01:00:00Z"))
        val leg = placeLeg(destinationMode = MODE_CAR)
        stubFiveWeekdays(keptFive)

        // when
        measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then
        assertThat(departures.map { it.toLocalDate() }.distinct()).containsExactly(
            LocalDate.of(2027, 1, 11),
            LocalDate.of(2027, 1, 12),
            LocalDate.of(2027, 1, 13),
            LocalDate.of(2027, 1, 14),
            LocalDate.of(2027, 1, 15),
        )
        assertThat(samples().single().summary).isEqualTo("15.8km, 유료도로 없음 · 5일 예측 중앙값")
        assertThat(usageCount(MODE_CAR, LocalDate.of(2027, 1, 8))).isEqualTo(10)
    }

    @Test
    fun `평일이 공휴일인 주는 7일 안의 나머지 평일 4일로 중앙값을 낸다`() {
        // given — 2026-12-23(수) 10:00 KST. 12/25(금, 기독탄신일)과 주말을 건너뛴다. 12/31 부터는 8일 뒤라 보지 않는다
        clock.fix(Instant.parse("2026-12-23T01:00:00Z"))
        val leg = placeLeg(destinationMode = MODE_CAR)
        stubFiveWeekdays(keptFive)

        // when
        measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 12/24 목 · 12/28 월 · 12/29 화 · 12/30 수. 5일 미만이어도 그 중앙값을 저장한다
        assertThat(departures.map { it.toLocalDate() }.distinct()).containsExactly(
            LocalDate.of(2026, 12, 24),
            LocalDate.of(2026, 12, 28),
            LocalDate.of(2026, 12, 29),
            LocalDate.of(2026, 12, 30),
        )
        // then — 요약은 분 순 가운데(짝수면 아래쪽) 구간(24분)의 것
        verify(exactly = 8) { naviClient.predict(any(), any(), any(), any(), any()) }
        assertThat(samples().single().summary).isEqualTo("15.4km, 유료도로 없음 · 4일 예측 중앙값")
        assertThat(samples().single().minutes).isEqualTo(25)
        assertThat(samples().single().measuredDate).isEqualTo(LocalDate.of(2026, 12, 24))
    }

    @Test
    fun `7일 안에 평일이 하나도 없으면 부르지 않고 예측 가능한 평일 없음으로 남긴다`() {
        // given — 화요일. 다음 주 평일이 모두 공휴일이라고 친다
        val leg = placeLeg(destinationMode = MODE_CAR)
        every { holidays.isHoliday(any()) } returns true

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then
        assertThat(results).containsExactly(
            HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "예측 가능한 평일 없음"),
        )
        verify(exactly = 0) { naviClient.predict(any(), any(), any(), any(), any()) }
        assertThat(samples()).isEmpty()
        assertThat(usageCount(MODE_CAR)).isNull()
    }

    @Test
    fun `다른 날 다시 예측해도 구간의 PRED 행은 하나다 — 가장 나중 값을 남긴다`() {
        // given — 화요일(첫 목표 평일 12/16)에 한 번
        val leg = placeLeg(destinationMode = MODE_CAR)
        stubFiveWeekdays(keptFive)
        measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // when — 금요일(첫 목표 평일 12/21)에 다른 값으로 다시 잰다
        val later = Instant.parse("2026-12-18T01:00:00Z")
        clock.fix(later)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns prediction(31, 17000, 1000)
        measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 예전 행(measured_date 12/16)은 지워지고 새 행 하나만 남는다
        val rows = samples()
        assertThat(rows).hasSize(1)
        assertThat(rows[0].slot).isEqualTo("PRED")
        assertThat(rows[0].minutes).isEqualTo(31)
        assertThat(rows[0].measuredDate).isEqualTo(LocalDate.of(2026, 12, 21))
        assertThat(rows[0].measuredAt).isEqualTo(later)
    }

    @Test
    fun `자차 예측의 유류비는 노트 설정의 연비·유류비로 계산한다`() {
        // given — 연비 10.0 km/L · 유류비 2000원/L
        val leg = placeLeg(destinationMode = MODE_CAR)
        jdbcClient.sql(
            """UPDATE home_note SET settings = '{"fuel_efficiency": 10.0, "fuel_price": 2000}'::jsonb WHERE id = :id""",
        )
            .param("id", leg.noteId)
            .update()
        stubFiveWeekdays(keptFive)

        // when
        measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 유류비 round(15.8÷10×2000)=3160 + 통행료 중앙값 500 = 3660
        assertThat(samples().single().fareWon).isEqualTo(3660)
    }

    @Test
    fun `자차 예측이 모두 실패하면 표본을 남기지 않고 마지막 실패 이유를 돌려준다`() {
        // given
        val leg = placeLeg(destinationMode = MODE_CAR)
        every { naviClient.predict(any(), any(), any(), any(), any()) } throws KakaoApiException(429, "HTTP 429")

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 첫 호출이 실패한 날은 두 번째 호출을 하지 않는다 (5일 × 1회)
        assertThat(results).containsExactly(HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "HTTP 429"))
        assertThat(samples()).isEmpty()
        verify(exactly = 5) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `자차 예측의 두 번째 호출이 모두 실패하면 남길 값이 없어 실패다`() {
        // given — 첫 호출은 매일 되고 두 번째 호출만 전부 실패한다
        val leg = placeLeg(destinationMode = MODE_CAR)
        var calls = 0
        every { naviClient.predict(any(), any(), any(), any(), any()) } answers {
            calls++
            if (calls % 2 == 1) firstPass else throw KakaoApiException(null, "요청 실패(TimeoutException)")
        }

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 5일 × 2회 다 불렀지만 남길 값이 없다
        assertThat(results).containsExactly(HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "호출 실패"))
        assertThat(samples()).isEmpty()
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `자차 예측 중에 일일 상한에 닿으면 더 부르지 않고 남은 날은 실패로 친다`() {
        // given — 자차를 상한 직전까지 이미 썼다: 첫 호출이 상한 번째(허용), 두 번째가 그다음(막힘)
        val leg = placeLeg(destinationMode = MODE_CAR)
        setUsageCount(MODE_CAR, carCap - 1)

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then — 남은 날도 전부 막혀 저장할 값이 없다
        assertThat(results).containsExactly(HomeMeasureResult.Failure(leg.candidateId, leg.destinationId, "일일 상한 도달"))
        verify(exactly = 1) { naviClient.predict(any(), any(), any(), any(), any()) }
        assertThat(samples()).isEmpty()
    }

    @Test
    fun `지금 측정은 대중교통 구간과 자차 구간을 함께 잰다`() {
        // given — 후보지 1개 · 대중교통 목적지 · 자차 목적지
        val leg = placeLeg()
        val carDestinationId = carDestination(leg.noteId, name = "본사")
        stubRoute(minutes = 22)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns prediction(24, 15400, 0)

        // when
        val report = measureService.measureNow(leg.noteId)

        // then
        assertThat(report.requested).isEqualTo(2)
        assertThat(report.succeeded).isEqualTo(2)
        assertThat(report.failed).isEmpty()
        assertThat(samples().map { Triple(it.candidateId, it.destinationId, it.slot) }).containsExactly(
            Triple(leg.candidateId, leg.destinationId, "NOW"),
            Triple(leg.candidateId, carDestinationId, "PRED"),
        )
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(1)
        assertThat(usageCount(MODE_CAR)).isEqualTo(10)
    }

    @Test
    fun `후보지의 갱신은 그 후보지와 노트의 켜진 목적지마다 수단에 맞게 잰다 — 다른 후보지는 건드리지 않는다`() {
        // given — 자차 목적지 1개 · 꺼진 자차 목적지 1개 · 다른 후보지 1개
        val leg = placeLeg()
        val carDestinationId = carDestination(leg.noteId, name = "본사")
        fixtures.insertDestination(leg.noteId, name = "꺼진 본사", mode = MODE_CAR, enabled = false)
        fixtures.insertCandidate(leg.noteId, name = "A2")
        stubRoute(minutes = 22)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns prediction(24, 15400, 0)

        // when
        val results = measureService.refreshLegsOfCandidate(leg.noteId, leg.candidateId)

        // then — 대중교통 목적지는 지금 측정, 자차 목적지는 예측. 다른 후보지·꺼진 목적지는 재지 않는다
        assertThat(results).hasSize(2).allMatch { it is HomeMeasureResult.Success }
        assertThat(
            samples().map {
                Triple(it.candidateId, it.destinationId, it.slot)
            },
        ).containsExactly(
            Triple(leg.candidateId, leg.destinationId, "NOW"),
            Triple(leg.candidateId, carDestinationId, "PRED"),
        )
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `목적지의 갱신은 모든 후보지 × 그 목적지를 수단에 맞게 잰다`() {
        // given — 대중교통 목적지 1개 · 후보지 2개
        val leg = placeLeg()
        val c2 = fixtures.insertCandidate(leg.noteId, name = "A2")
        stubRoute(minutes = 22)

        // when
        val results = measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId)

        // then
        assertThat(results).hasSize(2).allMatch { it is HomeMeasureResult.Success }
        assertThat(samples().map { it.candidateId to it.slot }).containsExactly(leg.candidateId to "NOW", c2 to "NOW")
        verify(exactly = 0) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `꺼진 목적지는 갱신하지 않는다`() {
        // given
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        fixtures.insertCandidate(noteId, name = "A1")
        val destinationId = fixtures.insertDestination(noteId, name = "꺼진 회사", enabled = false)
        stubRoute(minutes = 22)

        // when
        val results = measureService.refreshLegsOfDestination(noteId, destinationId)

        // then
        assertThat(results).isEmpty()
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `목적지가 없는 노트에서 후보지를 갱신하면 아무것도 부르지 않는다`() {
        // given
        val leg = placeLeg()
        jdbcClient.sql("DELETE FROM home_destination WHERE note_id = :id").param("id", leg.noteId).update()

        // when
        val results = measureService.refreshLegsOfCandidate(leg.noteId, leg.candidateId)

        // then
        assertThat(results).isEmpty()
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        verify(exactly = 0) { naviClient.predict(any(), any(), any(), any(), any()) }
        assertThat(usageCount(MODE_TRANSIT)).isNull()
        assertThat(usageCount(MODE_CAR)).isNull()
    }
}
