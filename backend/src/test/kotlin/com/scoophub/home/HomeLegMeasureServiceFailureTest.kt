package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.home.repository.HomeLegSampleCommandRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_CAR
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_TRANSIT
import com.scoophub.home.service.HomeLegMeasureService
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant
import java.time.LocalDate

/**
 * 측정 서비스는 카카오 예외(호출 실패·경로 없음)만 실패 결과로 바꾼다. 저장 실패나 카카오 예외가 아닌 뜻밖의 오류는
 * 조용히 "측정 실패" 로 삼키지 않고 예외로 번져 호출자(퍼사드·잡)가 스택과 함께 기록한다.
 * 표본 저장소는 이 클래스에서만 목으로 바꾼다 — 실제 저장소는 DB 가 정상이면 실패하지 않는다
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeLegMeasureServiceFailureTest @Autowired constructor(
    private val measureService: HomeLegMeasureService,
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

    @MockkBean
    private lateinit var sampleCommandRepository: HomeLegSampleCommandRepository

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    /** 2026-12-15(화) 07:30 KST */
    private val fixedNow: Instant = Instant.parse("2026-12-14T22:30:00Z")
    private val today: LocalDate = LocalDate.of(2026, 12, 15)

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        clock.fix(fixedNow)
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } returns
            KakaoTransitRoute(22, 1250, 1, 12300, "버스 1회(도보 4분)", "https://map.kakao.com/link/by/traffic/sample", "BUS")
        every { naviClient.predict(any(), any(), any(), any(), any()) } returns
            KakaoCarPrediction(24, 15400, 0, "15.4km, 유료도로 없음")
        every { sampleCommandRepository.deletePredictions(any(), any()) } returns 0
    }

    /** 노트(연 적 있음) · 후보지 1개 · 목적지 1개 */
    private fun placeLeg(destinationMode: String = MODE_TRANSIT): HomeTestFixtures.Leg {
        val noteId = fixtures.insertNote(lastOpenedAt = fixedNow)
        return HomeTestFixtures.Leg(
            noteId = noteId,
            candidateId = fixtures.insertCandidate(noteId, name = "A1"),
            destinationId = fixtures.insertDestination(noteId, name = "회사", mode = destinationMode),
        )
    }

    private fun usageCount(kind: String): Int? = jdbcClient.sql(
        "SELECT call_count FROM home_api_usage WHERE usage_date = :date AND api_kind = :kind",
    )
        .param("date", today)
        .param("kind", kind)
        .query(Int::class.java)
        .optional()
        .orElse(null)

    @Test
    fun `표본 저장이 실패하면 대중교통 측정은 실패 결과가 아니라 예외로 끝난다`() {
        // given — 카카오는 정상, 저장이 안 된다
        val leg = placeLeg()
        every { sampleCommandRepository.upsert(any()) } throws DataAccessResourceFailureException("connection refused")

        // when / then — 실패 결과로 감싸지 않고 그대로 번진다
        assertThatThrownBy {
            measureService.measureNow(leg.noteId)
        }.isInstanceOf(DataAccessResourceFailureException::class.java)
        verify(exactly = 1) { transitClient.route(any(), any(), any(), any(), any(), any()) }
    }

    @Test
    fun `표본 저장이 실패하면 자차 예측도 예외로 끝난다`() {
        // given
        val leg = placeLeg(destinationMode = MODE_CAR)
        every { sampleCommandRepository.upsert(any()) } throws DataAccessResourceFailureException("connection refused")

        // when / then
        assertThatThrownBy { measureService.measureNow(leg.noteId) }
            .isInstanceOf(DataAccessResourceFailureException::class.java)
        verify(exactly = 10) { naviClient.predict(any(), any(), any(), any(), any()) }
    }

    @Test
    fun `카카오 예외가 아닌 오류는 실패 결과(오류)로 바꾸지 않고 번진다`() {
        // given
        val leg = placeLeg()
        every { transitClient.route(any(), any(), any(), any(), any(), any()) } throws IllegalStateException("boom")

        // when / then
        assertThatThrownBy { measureService.measureNow(leg.noteId) }.isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 0) { sampleCommandRepository.upsert(any()) }
        // 호출 전에 상한을 예약한 것은 되돌리지 않는다 — 실제로 부른 횟수다
        assertThat(usageCount(MODE_TRANSIT)).isEqualTo(1)
    }

    @Test
    fun `자차 예측 중 카카오 예외가 아닌 오류도 실패 결과로 바꾸지 않고 번진다`() {
        // given
        val leg = placeLeg(destinationMode = MODE_CAR)
        every { naviClient.predict(any(), any(), any(), any(), any()) } throws IllegalStateException("boom")

        // when / then — 남은 평일을 계속 시도하지 않고 바로 번진다
        assertThatThrownBy { measureService.refreshLegsOfDestination(leg.noteId, leg.destinationId) }
            .isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 1) { naviClient.predict(any(), any(), any(), any(), any()) }
    }
}
