package com.scoophub.home.job

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoTransitRoute
import com.scoophub.home.HomeClockConfig
import com.scoophub.home.HomeTestFixtures
import com.scoophub.home.MutableClock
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
import tools.jackson.databind.node.JsonNodeFactory
import java.time.Instant
import java.time.temporal.ChronoUnit

/** 잡이 측정 서비스·저장소·카카오 모의와 함께 실제로 도는지 — 실행 여부만 시계로 바꿔 가며 본다 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeMeasureJobRunTest @Autowired constructor(
    private val job: HomeMeasureJob,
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
    private val params = JsonNodeFactory.instance.objectNode()

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        every {
            transitClient.route(any(), any(), any(), any(), any(), any())
        } returns
            KakaoTransitRoute(22, 1250, 1, 12300, "버스 1회(도보 4분)", "https://map.kakao.com/link/by/traffic/sample", "BUS")
    }

    @AfterEach
    fun tearDown() {
        // 시계 빈은 다른 테스트와 공유한다 — 흐르는 시계로 되돌린다
        clock.flow()
    }

    @Test
    fun `잡을 두 번 돌려도 구간·슬롯·날짜마다 표본은 하나다`() {
        // given
        val now = Instant.parse("2026-12-14T22:30:05Z") // 화요일 07:30:05 KST
        insertActiveLeg(now)

        // when
        job.run(params)
        job.run(params)

        // then
        val samples =
            jdbcClient.sql("SELECT slot, minutes FROM home_leg_sample").query { rs, _ ->
                rs.getString("slot") to
                    rs.getInt("minutes")
            }.list()
        assertThat(samples).containsExactly("0730" to 22)
    }

    @Test
    fun `주말·공휴일·슬롯 밖 실행에는 카카오를 부르지 않는다`() {
        // given
        val runs =
            listOf(
                "2026-12-18T22:30:00Z", // 토요일 07:30 KST
                "2026-12-24T22:30:00Z", // 기독탄신일(금) 07:30 KST
                "2026-12-14T23:10:00Z", // 화요일 08:10 KST — 슬롯 사이
            )
        insertActiveLeg(Instant.parse(runs.first()))

        // when
        runs.forEach {
            clock.fix(Instant.parse(it))
            job.run(params)
        }

        // then
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(fixtures.countSamples()).isEqualTo(0L)
    }

    @Test
    fun `15일 전에 연 노트는 잡이 재지 않는다`() {
        // given
        val now = Instant.parse("2026-12-14T22:30:00Z")
        clock.fix(now)
        val noteId = fixtures.insertNote(lastOpenedAt = now.minus(15, ChronoUnit.DAYS))
        fixtures.insertCandidate(noteId)
        fixtures.insertDestination(noteId)

        // when
        job.run(params)

        // then
        verify(exactly = 0) { transitClient.route(any(), any(), any(), any(), any(), any()) }
        assertThat(fixtures.countSamples()).isEqualTo(0L)
    }

    /** 슬롯 측정 대상이 되는 노트(연 날짜 있음) · 후보지 1개 · 목적지 1개 */
    private fun insertActiveLeg(openedAt: Instant): Long {
        clock.fix(openedAt)
        val noteId = fixtures.insertNote(lastOpenedAt = openedAt)
        fixtures.insertCandidate(noteId)
        fixtures.insertDestination(noteId)
        return noteId
    }
}
