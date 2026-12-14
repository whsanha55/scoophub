package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.home.config.HomeRefreshRunner
import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomeNoteRequest
import com.scoophub.home.enums.HomeCandidateKind
import com.scoophub.home.facade.HomeNoteFacade
import com.scoophub.home.service.HomeNoteService
import io.mockk.Runs
import io.mockk.every
import io.mockk.just
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalTime
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 노트 변경 뒤 구간 갱신 — 트랜잭션 밖에서 카카오를 부르고, 요청은 갱신이 끝나기 전에 돌아오며, 갱신이 실패해도 변경은 유지된다.
 * 갱신은 homeRefreshExecutor 로 넘겨지는데 이 컨텍스트에서는 실행기를 목으로 바꿔 기본적으로 바로 돌린다 (결과를 바로 볼 수 있게)
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeNoteFacadeTest @Autowired constructor(
    private val noteService: HomeNoteService,
    private val facade: HomeNoteFacade,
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

    @MockkBean(name = "homeRefreshExecutor")
    private lateinit var refreshExecutor: HomeRefreshRunner

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    /** 2026-12-15(화) 07:30 KST */
    private val fixedNow: Instant = Instant.parse("2026-12-14T22:30:00Z")

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        clock.fix(fixedNow)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns
            KakaoCarPrediction(24, 15400, 0, "15.4km, 유료도로 없음")
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } returns
            KakaoTransitRoute(22, 1250, 1, 12300, "버스 1회(도보 4분)", "https://map.kakao.com/link/by/traffic/sample", "BUS")
        // 갱신 작업을 넘겨받는 즉시 같은 스레드에서 돌린다
        every { refreshExecutor.execute(any()) } answers { firstArg<Runnable>().run() }
        // 컨텍스트가 내려갈 때 빈의 destroyMethod(close) 가 목을 부른다
        every { refreshExecutor.close() } just Runs
    }

    @AfterEach
    fun tearDown() {
        clock.flow()
    }

    private val carRequest =
        HomeDestinationRequest(
            name = "회사",
            lat = 37.3948,
            lng = 127.1116,
            arriveTime = LocalTime.of(8, 30),
            mode = "CAR",
        )

    private val transitRequest =
        HomeDestinationRequest(name = "본사", lat = 37.3948, lng = 127.1116, arriveTime = LocalTime.of(8, 30))

    private fun candidateRequest(name: String) = HomeCandidateRequest(
        name = name,
        kind = HomeCandidateKind.APARTMENT,
        lat = 37.4012,
        lng = 127.1082,
        depositWan = 0,
        rentWan = 50,
    )

    private fun createNote(): Long = requireNotNull(noteService.create(HomeNoteRequest(title = "노트")).id)

    private fun legsOf(slot: String): List<Pair<Long, Long>> = jdbcClient.sql(
        "SELECT candidate_id, destination_id FROM home_leg_sample WHERE slot = :slot ORDER BY id",
    )
        .param("slot", slot)
        .query { rs, _ -> rs.getLong("candidate_id") to rs.getLong("destination_id") }
        .list()

    /** 자차 예측(PRED) 표본의 구간 */
    private fun predictionIds(): List<Pair<Long, Long>> = legsOf("PRED")

    // ── 장소 검색 ─────────────────────────────────────────────────────────

    @Test
    fun `장소 검색은 2자 미만을 거르고 카카오 실패는 502 로, 성공은 응답 DTO 로 돌려준다`() {
        // given
        every { localClient.searchPlaces("판교테크노밸리") } returns
            listOf(
                KakaoPlace(
                    placeName = "판교테크노밸리",
                    addressName = "경기 성남시 분당구 삼평동 681",
                    roadAddressName = "경기 성남시 분당구 판교역로 146",
                    categoryName = "기관,단체 > 기업",
                    categoryGroupName = null,
                    phone = "031-000-0000",
                    lng = 127.1095,
                    lat = 37.4012,
                ),
            )

        // when / then
        val places = facade.searchPlaces(" 판교테크노밸리 ")
        assertThat(places.single().placeName).isEqualTo("판교테크노밸리")
        assertThat(places.single().addressName).isEqualTo("경기 성남시 분당구 삼평동 681")
        assertStatus(HttpStatus.BAD_REQUEST) { facade.searchPlaces(" 강 ") }
        every { localClient.searchPlaces("판교역") } throws KakaoApiException(429, "HTTP 429")
        assertStatus(HttpStatus.BAD_GATEWAY) { facade.searchPlaces("판교역") }
    }

    private fun assertStatus(status: HttpStatus, block: () -> Unit) {
        val exception = assertThrows<ResponseStatusException> { block() }
        assertThat(exception.statusCode).isEqualTo(status)
    }

    @Test
    fun `자차 목적지를 등록하면 모든 후보지와 그 목적지의 자차 예측을 받는다`() {
        // given — 후보지 2개짜리 노트
        val noteId = createNote()
        val c1 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val c2 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A2")).candidate.id)

        // when
        val destination = facade.addDestination(noteId, carRequest)

        // then — 후보지마다 평일 5일 × 2회
        val destinationId = requireNotNull(destination.id)
        assertThat(predictionIds()).containsExactly(c1 to destinationId, c2 to destinationId)
        verify(exactly = 20) { naviClient.predict(any(), any(), any(), any(), any()) }
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `대중교통 목적지를 등록하면 후보지마다 한 번씩 지금 측정한다 — 자차 예측은 부르지 않는다`() {
        // given — 후보지 2개짜리 노트
        val noteId = createNote()
        val c1 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val c2 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A2")).candidate.id)

        // when
        val destinationId = requireNotNull(facade.addDestination(noteId, transitRequest).id)

        // then — 지금 측정(NOW) 표본이 구간마다 하나씩
        assertThat(legsOf("NOW")).containsExactly(c1 to destinationId, c2 to destinationId)
        verify(exactly = 2) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        verify(exactly = 0) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `후보지를 등록하면 노트의 켜진 대중교통 목적지마다 그 후보지를 지금 측정한다`() {
        // given — 대중교통 목적지 2개 · 꺼진 목적지 1개 (측정 없이 서비스로만 넣는다)
        val noteId = createNote()
        val d1 = requireNotNull(noteService.addDestination(noteId, transitRequest).destination.id)
        val d2 = requireNotNull(noteService.addDestination(noteId, transitRequest.copy(name = "본사")).destination.id)
        noteService.addDestination(noteId, transitRequest.copy(name = "꺼진 곳", enabled = false))

        // when
        val candidateId = requireNotNull(facade.addCandidate(noteId, candidateRequest("A1")).id)

        // then
        assertThat(legsOf("NOW")).containsExactly(candidateId to d1, candidateId to d2)
        verify(exactly = 2) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `대중교통 목적지의 좌표를 바꾸면 그 구간을 다시 잰다 — 도착 시각만 바꾸면 재지 않는다`() {
        // given
        val noteId = createNote()
        val c1 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val destinationId = requireNotNull(facade.addDestination(noteId, transitRequest).id)

        // when — 지금 측정값은 도착 시각과 무관하므로 도착 시각만 바꾸면 부르지 않는다
        facade.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(arriveTime = LocalTime.of(9, 0)),
            setOf("arrive_time"),
        )
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }

        // 좌표가 바뀌면 지운 뒤 다시 잰다
        facade.patchDestination(noteId, destinationId, HomeDestinationRequest(lat = 37.5), setOf("lat"))

        // then
        verify(exactly = 2) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(legsOf("NOW")).containsExactly(c1 to destinationId)
    }

    @Test
    fun `등록은 갱신이 끝나기 전에 돌아온다 — 갱신은 실행기에 넘긴다`() {
        // given — 카카오 호출이 멈춰 있는 동안에도 등록은 돌아와야 한다
        val noteId = createNote()
        val candidateId = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val calling = CountDownLatch(1)
        val release = CountDownLatch(1)
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } answers {
            calling.countDown()
            release.await(10, TimeUnit.SECONDS)
            KakaoTransitRoute(22, 1250, 1, 12300, "버스 1회(도보 4분)", "https://map.kakao.com/link/by/traffic/sample", "BUS")
        }
        // 실행기 목은 진짜 스레드 하나에 넘긴다 — 운영의 homeRefreshExecutor 와 같은 형태다
        val pool = Executors.newSingleThreadExecutor()
        every { refreshExecutor.execute(any()) } answers { pool.execute(firstArg()) }

        // when
        val destination = facade.addDestination(noteId, transitRequest)

        // then — 호출이 끝나기 전인데 등록은 돌아왔고 표본은 아직 없다
        assertThat(calling.await(10, TimeUnit.SECONDS)).isTrue()
        assertThat(destination.id).isNotNull()
        assertThat(legsOf("NOW")).isEmpty()

        release.countDown()
        pool.shutdown()
        assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue()
        assertThat(legsOf("NOW")).containsExactly(candidateId to requireNotNull(destination.id))
    }

    @Test
    fun `자차 목적지의 도착 시각을 바꾸면 자차 예측을 다시 받는다`() {
        // given
        val noteId = createNote()
        val c1 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val destinationId = requireNotNull(facade.addDestination(noteId, carRequest).id)

        // when
        facade.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(arriveTime = LocalTime.of(9, 0)),
            setOf("arrive_time"),
        )

        // then — 같은 구간·같은 첫 평일이라 덮어쓴다
        assertThat(predictionIds()).containsExactly(c1 to destinationId)
        verify(exactly = 20) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `자차 목적지의 이름·방문 횟수를 바꾸면 자차 예측을 다시 부르지 않는다`() {
        // given
        val noteId = createNote()
        noteService.addCandidate(noteId, candidateRequest("A1"))
        val destinationId = requireNotNull(facade.addDestination(noteId, carRequest).id)

        // when
        facade.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(name = "본사", visitsPerWeek = 3),
            setOf("name", "visits_per_week"),
        )

        // then — 등록 때 부른 10회만
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `대중교통 목적지를 자차로 바꾸면 자차 예측을 받는다`() {
        // given
        val noteId = createNote()
        val c1 = requireNotNull(noteService.addCandidate(noteId, candidateRequest("A1")).candidate.id)
        val destinationId = requireNotNull(facade.addDestination(noteId, transitRequest).id)

        // when — 등록 때 지금 측정 1회, 수단을 바꾸면 표본을 지우고 자차 예측을 받는다
        facade.patchDestination(noteId, destinationId, HomeDestinationRequest(mode = "CAR"), setOf("mode"))

        // then
        assertThat(predictionIds()).containsExactly(c1 to destinationId)
        assertThat(legsOf("NOW")).isEmpty()
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `후보지를 등록하면 자차 목적지와는 예측을, 대중교통 목적지와는 지금 측정을 받는다`() {
        // given — 자차 목적지 1개 · 대중교통 목적지 1개 (후보지가 없어 등록 때는 아무것도 재지 않는다)
        val noteId = createNote()
        val carDestinationId = requireNotNull(facade.addDestination(noteId, carRequest).id)
        val transitDestinationId = requireNotNull(facade.addDestination(noteId, transitRequest).id)

        // when
        val candidateId = requireNotNull(facade.addCandidate(noteId, candidateRequest("A1")).id)

        // then — 수단별로: 자차 구간은 예측, 대중교통 구간은 지금 측정
        assertThat(predictionIds()).containsExactly(candidateId to carDestinationId)
        assertThat(legsOf("NOW")).containsExactly(candidateId to transitDestinationId)
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `후보지의 좌표를 바꾸면 그 후보지의 자차 예측을 다시 받는다`() {
        // given — 후보지 2개
        val noteId = createNote()
        val destinationId = requireNotNull(facade.addDestination(noteId, carRequest).id)
        val c1 = requireNotNull(facade.addCandidate(noteId, candidateRequest("A1")).id)
        facade.addCandidate(noteId, candidateRequest("A2"))

        // when — A1 의 좌표를 옮긴다
        facade.patchCandidate(noteId, c1, HomeCandidateRequest(lat = 37.5, lng = 127.1), setOf("lat", "lng"))

        // then — A1 의 예측만 다시 받는다 (행은 같은 구간·날짜라 덮어쓴다)
        assertThat(predictionIds()).hasSize(2)
        verify(exactly = 30) { naviClient.predict(any(), any(), any(), any(), any()) }
        assertThat(destinationId).isNotNull
    }

    @Test
    fun `후보지의 이름을 바꾸면 자차 예측을 다시 부르지 않는다`() {
        // given
        val noteId = createNote()
        facade.addDestination(noteId, carRequest)
        val candidateId = requireNotNull(facade.addCandidate(noteId, candidateRequest("A1")).id)

        // when
        facade.patchCandidate(noteId, candidateId, HomeCandidateRequest(memo = "남향"), setOf("memo"))

        // then — 등록 때 부른 10회만
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `자차 예측이 모두 실패해도 목적지 등록·변경은 성공한다`() {
        // given
        val noteId = createNote()
        noteService.addCandidate(noteId, candidateRequest("A1"))
        every { naviClient.predict(any(), any(), any(), any(), any()) } throws KakaoApiException(429, "HTTP 429")

        // when — 목적지 등록과 좌표 변경 (트랜잭션은 이미 끝났다)
        val destination = facade.addDestination(noteId, carRequest)
        val patched = facade.patchDestination(
            noteId,
            requireNotNull(destination.id),
            HomeDestinationRequest(lat = 37.5),
            setOf("lat"),
        )

        // then — 요청은 성공하고 구간은 예측 없음으로 남는다
        assertThat(patched.id).isEqualTo(destination.id)
        assertThat(patched.lat).isEqualTo(37.5)
        assertThat(predictionIds()).isEmpty()
    }

    @Test
    fun `자차 예측 중에 뜻밖의 예외가 나도 등록은 성공한다`() {
        // given
        val noteId = createNote()
        noteService.addCandidate(noteId, candidateRequest("A1"))
        every { naviClient.predict(any(), any(), any(), any(), any()) } throws IllegalStateException("boom")

        // when / then
        assertThat(facade.addDestination(noteId, carRequest).id).isNotNull
        assertThat(predictionIds()).isEmpty()
    }
}
