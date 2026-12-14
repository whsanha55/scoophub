package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomeNoteRequest
import com.scoophub.home.enums.HomeCandidateKind
import com.scoophub.home.facade.HomeNoteFacade
import com.scoophub.home.service.HomeNoteService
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
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant
import java.time.LocalTime

/** 노트 변경 뒤 자차 구간의 예측 갱신 — 트랜잭션 밖에서 카카오를 부르고, 실패해도 변경은 유지된다 */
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

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    /** 2026-12-15(화) 07:30 KST */
    private val fixedNow: Instant = Instant.parse("2026-12-14T22:30:00Z")

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        clock.fix(fixedNow)
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns
            KakaoCarPrediction(24, 15400, 0, "15.4km, 유료도로 없음")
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

    private fun predictionIds(): List<Pair<Long, Long>> = jdbcClient.sql(
        "SELECT candidate_id, destination_id FROM home_leg_sample WHERE mode = 'CAR' ORDER BY id",
    )
        .query { rs, _ -> rs.getLong("candidate_id") to rs.getLong("destination_id") }
        .list()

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
    fun `대중교통 목적지를 등록하면 자차 예측을 부르지 않는다`() {
        // given
        val noteId = createNote()
        noteService.addCandidate(noteId, candidateRequest("A1"))

        // when
        facade.addDestination(noteId, transitRequest)

        // then
        assertThat(predictionIds()).isEmpty()
        verify(exactly = 0) { naviClient.predict(any(), any(), any(), any(), any()) }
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

        // when
        facade.patchDestination(noteId, destinationId, HomeDestinationRequest(mode = "CAR"), setOf("mode"))

        // then
        assertThat(predictionIds()).containsExactly(c1 to destinationId)
    }

    @Test
    fun `후보지를 등록하면 노트의 자차 목적지마다 그 후보지의 예측을 받는다`() {
        // given — 자차 목적지 1개 · 대중교통 목적지 1개
        val noteId = createNote()
        val carDestinationId = requireNotNull(facade.addDestination(noteId, carRequest).id)
        val transitDestinationId = requireNotNull(facade.addDestination(noteId, transitRequest).id)

        // when
        val candidateId = requireNotNull(facade.addCandidate(noteId, candidateRequest("A1")).id)

        // then — 자차 목적지와 이루는 구간만
        assertThat(predictionIds()).containsExactly(candidateId to carDestinationId)
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(transitDestinationId).isNotNull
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
